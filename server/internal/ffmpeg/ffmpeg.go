// Package ffmpeg runs ffprobe and ffmpeg as child processes. Every call takes a context and
// uses exec.CommandContext, so cancelling a job (or SIGTERM) kills the child: no orphans.
// Inputs are passed as "file:" URLs so a filename can never be read as an option or a
// protocol (a title starting with "-", or containing "http:").
package ffmpeg

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"image/jpeg"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Tools holds resolved binary paths. Use Find to build one.
type Tools struct {
	FFmpeg  string
	FFprobe string
	// Nice, when > 0, runs children under `nice -n Nice` so a big extraction can't starve
	// the request path (M17).
	Nice int
}

// Find resolves ffmpeg and ffprobe on PATH once, at startup.
func Find() (Tools, error) {
	ff, err := exec.LookPath("ffmpeg")
	if err != nil {
		return Tools{}, fmt.Errorf("ffmpeg not found on PATH: %w", err)
	}
	fp, err := exec.LookPath("ffprobe")
	if err != nil {
		return Tools{}, fmt.Errorf("ffprobe not found on PATH: %w", err)
	}
	return Tools{FFmpeg: ff, FFprobe: fp}, nil
}

func input(path string) string {
	abs, err := filepath.Abs(path)
	if err != nil {
		abs = path
	}
	return "file:" + abs
}

// limitedBuffer keeps the last bytes of stderr: enough to explain a failure, never unbounded.
type limitedBuffer struct {
	buf bytes.Buffer
	max int
}

func (b *limitedBuffer) Write(p []byte) (int, error) {
	n := len(p)
	b.buf.Write(p)
	if over := b.buf.Len() - b.max; over > 0 {
		b.buf.Next(over)
	}
	return n, nil
}

func (t Tools) run(ctx context.Context, bin string, args ...string) ([]byte, error) {
	if t.Nice > 0 {
		args = append([]string{"-n", strconv.Itoa(t.Nice), bin}, args...)
		bin = "nice"
	}
	cmd := exec.CommandContext(ctx, bin, args...)
	cmd.Stdin = nil
	var stdout bytes.Buffer
	stderr := &limitedBuffer{max: 4 << 10}
	cmd.Stdout, cmd.Stderr = &stdout, stderr
	cmd.WaitDelay = 2 * time.Second // after a kill, don't wait forever on inherited pipes
	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		msg := strings.TrimSpace(stderr.buf.String())
		if msg == "" {
			msg = err.Error()
		}
		return nil, fmt.Errorf("%s: %s", filepath.Base(bin), msg)
	}
	return stdout.Bytes(), nil
}

// Probe is what ffprobe reports about a video's first video stream.
type Probe struct {
	Duration time.Duration
	Width    int
	Height   int
	Codec    string
	FPS      float64
}

type probeJSON struct {
	Format struct {
		Duration string `json:"duration"`
	} `json:"format"`
	Streams []struct {
		CodecName    string `json:"codec_name"`
		Width        int    `json:"width"`
		Height       int    `json:"height"`
		AvgFrameRate string `json:"avg_frame_rate"`
		Duration     string `json:"duration"`
	} `json:"streams"`
}

// Probe reads container and stream metadata without decoding frames.
func (t Tools) Probe(ctx context.Context, path string) (Probe, error) {
	out, err := t.run(ctx, t.FFprobe, "-v", "error", "-print_format", "json",
		"-show_entries", "format=duration:stream=codec_name,width,height,avg_frame_rate,duration",
		"-select_streams", "v:0", input(path))
	if err != nil {
		return Probe{}, err
	}
	var pj probeJSON
	if err := json.Unmarshal(out, &pj); err != nil {
		return Probe{}, fmt.Errorf("ffprobe output: %w", err)
	}
	if len(pj.Streams) == 0 {
		return Probe{}, errors.New("no video stream")
	}
	s := pj.Streams[0]
	d := parseSeconds(pj.Format.Duration)
	if d == 0 {
		d = parseSeconds(s.Duration)
	}
	if d <= 0 {
		return Probe{}, errors.New("unknown duration")
	}
	return Probe{Duration: d, Width: s.Width, Height: s.Height, Codec: s.CodecName, FPS: parseRate(s.AvgFrameRate)}, nil
}

func parseSeconds(s string) time.Duration {
	f, err := strconv.ParseFloat(s, 64)
	if err != nil || f < 0 {
		return 0
	}
	return time.Duration(f * float64(time.Second))
}

// parseRate turns "24000/1001" into 23.976.
func parseRate(s string) float64 {
	num, den, ok := strings.Cut(s, "/")
	if !ok {
		f, _ := strconv.ParseFloat(s, 64)
		return f
	}
	n, err1 := strconv.ParseFloat(num, 64)
	d, err2 := strconv.ParseFloat(den, 64)
	if err1 != nil || err2 != nil || d == 0 {
		return 0
	}
	return n / d
}

// Thumbnail writes one JPEG frame at `at` to dst, scaled to `width` pixels wide.
// `-ss` before `-i` seeks by keyframe in the container (fast) instead of decoding up to `at`.
// It writes a temp file and renames it, so a reader never sees half a JPEG.
func (t Tools) Thumbnail(ctx context.Context, src, dst string, at time.Duration, width int) error {
	return t.atomicWrite(dst, ".jpg", func(tmp string) error {
		_, err := t.run(ctx, t.FFmpeg, "-nostdin", "-hide_banner", "-loglevel", "error",
			"-ss", seconds(at), "-i", input(src),
			"-frames:v", "1", "-vf", fmt.Sprintf("scale=%d:-2", width), "-q:v", "4",
			"-y", input(tmp))
		return err
	})
}

func seconds(d time.Duration) string {
	return strconv.FormatFloat(d.Seconds(), 'f', 3, 64)
}

// atomicWrite runs produce with a temp path next to dst, then renames it into place.
func (t Tools) atomicWrite(dst, ext string, produce func(tmp string) error) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Dir(dst), ".tmp-*"+ext)
	if err != nil {
		return err
	}
	tmp := f.Name()
	f.Close()
	defer os.Remove(tmp) // no-op after a successful rename
	if err := produce(tmp); err != nil {
		return err
	}
	if fi, err := os.Stat(tmp); err != nil || fi.Size() == 0 {
		return errors.New("ffmpeg produced no output")
	}
	if err := os.Chmod(tmp, 0o644); err != nil { // CreateTemp makes 0600
		return err
	}
	return os.Rename(tmp, dst)
}

// PreviewSegments picks where the long-press montage cuts from: four 3-second moments at
// 15/35/55/75% of the film. Short clips get one cut from the start instead.
func PreviewSegments(d time.Duration) []time.Duration {
	if d < 20*time.Second {
		return []time.Duration{0}
	}
	return []time.Duration{d * 15 / 100, d * 35 / 100, d * 55 / 100, d * 75 / 100}
}

// Preview writes a muted 360p montage of 3-second cuts to dst, in one ffmpeg run: each cut is
// its own fast-seeked input, joined with the concat filter and re-encoded, so cuts start on
// the exact frame (copying would snap to keyframes). Small GOP and +faststart so the phone can
// start playing from the first bytes.
func (t Tools) Preview(ctx context.Context, src, dst string, d time.Duration) error {
	segs := PreviewSegments(d)
	cut := 3 * time.Second
	if len(segs) == 1 {
		cut = min(d, 6*time.Second)
	}
	return t.atomicWrite(dst, ".mp4", func(tmp string) error {
		args := []string{"-nostdin", "-hide_banner", "-loglevel", "error"}
		var filter strings.Builder
		for i, at := range segs {
			args = append(args, "-ss", seconds(at), "-t", seconds(cut), "-i", input(src))
			fmt.Fprintf(&filter, "[%d:v]scale=-2:360,setsar=1,fps=24[v%d];", i, i)
		}
		for i := range segs {
			fmt.Fprintf(&filter, "[v%d]", i)
		}
		fmt.Fprintf(&filter, "concat=n=%d:v=1:a=0[out]", len(segs))
		args = append(args, "-filter_complex", filter.String(), "-map", "[out]", "-an",
			"-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-g", "24", "-pix_fmt", "yuv420p",
			"-movflags", "+faststart", "-f", "mp4", "-y", input(tmp))
		_, err := t.run(ctx, t.FFmpeg, args...)
		return err
	})
}

// Short writes one shorts clip: dur from start, re-encoded so it starts on the exact frame,
// at most 720p tall (never upscaled), AAC stereo if the source has audio, GOP 48 (2 s at 24 fps)
// and +faststart for instant playback while swiping.
func (t Tools) Short(ctx context.Context, src, dst string, start, dur time.Duration) error {
	return t.atomicWrite(dst, ".mp4", func(tmp string) error {
		_, err := t.run(ctx, t.FFmpeg, "-nostdin", "-hide_banner", "-loglevel", "error",
			"-ss", seconds(start), "-t", seconds(dur), "-i", input(src),
			"-map", "0:v:0", "-map", "0:a:0?",
			"-vf", "scale=-2:'min(720,ih)':flags=bicubic,setsar=1",
			"-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-g", "48", "-pix_fmt", "yuv420p",
			"-c:a", "aac", "-b:a", "128k", "-ac", "2",
			"-movflags", "+faststart", "-f", "mp4", "-y", input(tmp))
		return err
	})
}

// Sheet is the layout of a storyboard: tiles left to right, top to bottom, tile i showing the
// film between i and i+1 intervals.
type Sheet struct {
	Interval              time.Duration
	Count, Columns, Rows  int
	TileWidth, TileHeight int
}

const (
	storyboardTiles   = 100 // a phone's seek bar can't aim finer than 1% anyway
	storyboardColumns = 10
	storyboardBox     = 320 // longest side of a tile, in pixels
	// Below this spacing keyframes are too far apart to tell tiles apart, and the film is short
	// enough to decode whole.
	storyboardKeyframesFrom = 5 * time.Second
)

// StoryboardLayout spreads up to 100 tiles over a film, never closer than a second.
func StoryboardLayout(d time.Duration) Sheet {
	every := max((d+storyboardTiles-1)/storyboardTiles, time.Second).Round(time.Millisecond)
	n := min(max(int((d+every-1)/every), 1), storyboardTiles)
	return Sheet{Interval: every, Count: n, Columns: min(n, storyboardColumns), Rows: (n + storyboardColumns - 1) / storyboardColumns}
}

// Storyboard writes the seek-bar thumbnails of a film of length d as one JPEG sheet. Long films
// decode keyframes only: in an MP4 the rest isn't even read (1.6 s for an hour of 1080p).
func (t Tools) Storyboard(ctx context.Context, src, dst string, d time.Duration) (Sheet, error) {
	s := StoryboardLayout(d)
	args := []string{"-nostdin", "-hide_banner", "-loglevel", "error"}
	if s.Interval >= storyboardKeyframesFrom {
		args = append(args, "-discard", "nokey", "-skip_frame", "nokey")
	}
	// tpad repeats the last frame for as long as asked, so a file shorter than its stated
	// duration still fills the sheet; -frames:v 1 ends the run once the sheet is full.
	filter := fmt.Sprintf("fps=1000/%d:start_time=0,scale=iw*sar:ih,setsar=1,"+
		"scale=%d:%d:force_original_aspect_ratio=decrease:force_divisible_by=2,"+
		"tpad=stop_mode=clone:stop=-1,tile=%dx%d",
		s.Interval.Milliseconds(), storyboardBox, storyboardBox, s.Columns, s.Rows)
	err := t.atomicWrite(dst, ".jpg", func(tmp string) error {
		if _, err := t.run(ctx, t.FFmpeg, append(args, "-i", input(src), "-map", "0:v:0", "-vf", filter,
			"-frames:v", "1", "-q:v", "5", "-y", input(tmp))...); err != nil {
			return err
		}
		// The tile size is read back, not computed: only ffmpeg knows about rotation flags.
		f, err := os.Open(tmp)
		if err != nil {
			return err
		}
		defer f.Close()
		c, err := jpeg.DecodeConfig(f)
		if err != nil {
			return fmt.Errorf("storyboard sheet: %w", err)
		}
		s.TileWidth, s.TileHeight = c.Width/s.Columns, c.Height/s.Rows
		return nil
	})
	return s, err
}
