package ffmpeg

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

// fixture generates a 4-second test video with ffmpeg itself: no binary files in git.
func fixture(t *testing.T) (Tools, string) {
	t.Helper()
	tools, err := Find()
	if err != nil {
		t.Skip(err)
	}
	dir := t.TempDir()
	src := filepath.Join(dir, "-tricky name: http.mp4") // must not be read as an option or URL
	cmd := exec.Command(tools.FFmpeg, "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=25",
		"-t", "4", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-y", "file:"+src)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("make fixture: %v %s", err, out)
	}
	return tools, src
}

func TestProbeAndThumbnail(t *testing.T) {
	tools, src := fixture(t)
	ctx := context.Background()

	p, err := tools.Probe(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	if p.Width != 320 || p.Height != 240 || p.Codec != "h264" || p.FPS != 25 || p.Duration < 3900*time.Millisecond || p.Duration > 4100*time.Millisecond {
		t.Fatalf("probe = %+v", p)
	}

	dst := filepath.Join(t.TempDir(), "thumbs", "x.jpg")
	if err := tools.Thumbnail(ctx, src, dst, 2*time.Second, 160); err != nil {
		t.Fatal(err)
	}
	if fi, err := os.Stat(dst); err != nil || fi.Size() == 0 {
		t.Fatalf("thumbnail: %v", err)
	}
	if left, _ := filepath.Glob(filepath.Join(filepath.Dir(dst), ".tmp-*")); len(left) != 0 {
		t.Fatalf("temp files left: %v", left)
	}
}

func TestProbeErrors(t *testing.T) {
	tools, _ := fixture(t)
	junk := filepath.Join(t.TempDir(), "junk.mp4")
	os.WriteFile(junk, []byte("not a video"), 0o644)
	if _, err := tools.Probe(context.Background(), junk); err == nil {
		t.Fatal("probe of junk succeeded")
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := tools.Probe(ctx, junk); err != context.Canceled {
		t.Fatalf("cancelled probe err = %v", err)
	}
}

func TestParseRate(t *testing.T) {
	for in, want := range map[string]float64{"24/1": 24, "30000/1001": 30000.0 / 1001, "0/0": 0, "25": 25, "x": 0} {
		if got := parseRate(in); got != want {
			t.Errorf("parseRate(%q) = %v", in, got)
		}
	}
}

func TestPreview(t *testing.T) {
	tools, src := fixture(t)
	ctx := context.Background()
	long := filepath.Join(t.TempDir(), "long.mp4")
	cmd := exec.Command(tools.FFmpeg, "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=640x480:rate=25",
		"-t", "30", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-y", long)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v %s", err, out)
	}
	for name, c := range map[string]struct {
		src  string
		dur  time.Duration
		want time.Duration
	}{
		"montage": {long, 30 * time.Second, 12 * time.Second},
		"short":   {src, 4 * time.Second, 4 * time.Second},
	} {
		dst := filepath.Join(t.TempDir(), "p.mp4")
		if err := tools.Preview(ctx, c.src, dst, c.dur); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		p, err := tools.Probe(ctx, dst)
		if err != nil {
			t.Fatal(err)
		}
		if p.Height != 360 || p.Duration < c.want-300*time.Millisecond || p.Duration > c.want+300*time.Millisecond {
			t.Errorf("%s: preview = %+v; want 360p, %v", name, p, c.want)
		}
	}
}

func TestShort(t *testing.T) {
	tools, _ := fixture(t)
	src := filepath.Join(t.TempDir(), "two-min.mp4")
	cmd := exec.Command(tools.FFmpeg, "-nostdin", "-loglevel", "error",
		"-f", "lavfi", "-i", "testsrc=size=1920x1080:rate=24", "-f", "lavfi", "-i", "sine=frequency=440",
		"-t", "120", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-y", src)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v %s", err, out)
	}
	dst := filepath.Join(t.TempDir(), "s.mp4")
	if err := tools.Short(context.Background(), src, dst, 40*time.Second, 30*time.Second); err != nil {
		t.Fatal(err)
	}
	p, err := tools.Probe(context.Background(), dst)
	if err != nil || p.Height != 720 || p.Duration < 29500*time.Millisecond || p.Duration > 30500*time.Millisecond {
		t.Fatalf("short = %+v, %v", p, err)
	}
	out, err := exec.Command(tools.FFprobe, "-v", "error", "-select_streams", "a", "-show_entries", "stream=channels", "-of", "csv=p=0", dst).Output()
	if err != nil || string(out) != "2\n" {
		t.Fatalf("audio channels = %q, %v", out, err)
	}
}

func TestStoryboardLayout(t *testing.T) {
	for d, want := range map[time.Duration]Sheet{
		500 * time.Millisecond:   {Interval: time.Second, Count: 1, Columns: 1, Rows: 1},
		4 * time.Second:          {Interval: time.Second, Count: 4, Columns: 4, Rows: 1},
		25500 * time.Millisecond: {Interval: time.Second, Count: 26, Columns: 10, Rows: 3},
		2 * time.Hour:            {Interval: 72 * time.Second, Count: 100, Columns: 10, Rows: 10},
	} {
		if got := StoryboardLayout(d); got != want {
			t.Errorf("%v: %+v, want %+v", d, got, want)
		}
	}
	for d := time.Millisecond; d < 4*time.Hour; d += 977 * time.Millisecond { // every moment has a tile
		if s := StoryboardLayout(d); s.Count > 100 || s.Interval*time.Duration(s.Count) < d-100*time.Millisecond {
			t.Fatalf("%v: %+v", d, s)
		}
	}
}

func TestStoryboard(t *testing.T) {
	tools, src := fixture(t)
	dst := filepath.Join(t.TempDir(), "storyboards", "x.jpg")
	s, err := tools.Storyboard(context.Background(), src, dst, 4*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	if s.Count != 4 || s.TileWidth != 320 || s.TileHeight != 240 {
		t.Fatalf("sheet = %+v", s)
	}
	// The container claims more than there is: the sheet is still filled.
	if s, err = tools.Storyboard(context.Background(), src, dst, 12*time.Second); err != nil || s.Rows != 2 || s.TileHeight != 240 {
		t.Fatalf("short file = %+v, %v", s, err)
	}
	junk := filepath.Join(t.TempDir(), "junk.mp4")
	os.WriteFile(junk, []byte("not a video"), 0o644)
	if _, err := tools.Storyboard(context.Background(), junk, dst, time.Minute); err == nil {
		t.Fatal("storyboard of junk succeeded")
	}
}
