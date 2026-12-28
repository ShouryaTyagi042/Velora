// Command extractbench times one extraction round (ffprobe + thumbnail per video) over a
// generated set of videos at several worker counts, to choose VELORA_WORKERS (ADR 010).
//
//	go run ./bench/extractbench [-n 16] [-workers 1,2,4,8]
package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/extractor"
	"github.com/ShouryaTyagi042/Velora/server/internal/ffmpeg"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

type store struct {
	mu      sync.Mutex
	pending map[string]media.PendingVideo
}

func (s *store) PendingVideos(ctx context.Context, limit, _ int) ([]media.PendingVideo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []media.PendingVideo
	for _, p := range s.pending {
		if len(out) < limit {
			out = append(out, p)
		}
	}
	return out, nil
}

func (s *store) SetVideoMetadata(ctx context.Context, id string, _ media.VideoMeta, _ time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.pending, id)
	return nil
}

func (s *store) RecordVideoFailure(ctx context.Context, id, msg string, _ time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.pending, id)
	return fmt.Errorf("unexpected failure: %s", msg)
}

func main() {
	n := flag.Int("n", 16, "videos")
	workersFlag := flag.String("workers", "1,2,4,8", "worker counts")
	flag.Parse()

	tools, err := ffmpeg.Find()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	dir, _ := os.MkdirTemp("", "extractbench")
	defer os.RemoveAll(dir)
	fmt.Printf("generating %d 30 s 1080p H.264 videos…\n", *n)
	for i := range *n {
		out := filepath.Join(dir, fmt.Sprintf("v%02d.mp4", i))
		cmd := exec.Command(tools.FFmpeg, "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i",
			fmt.Sprintf("testsrc2=size=1920x1080:rate=24,hue=h=%d", i*20), "-t", "30", "-pix_fmt", "yuv420p",
			"-c:v", "libx264", "-preset", "ultrafast", "-g", "48", "-y", out)
		if b, err := cmd.CombinedOutput(); err != nil {
			fmt.Fprintln(os.Stderr, err, string(b))
			os.Exit(1)
		}
	}
	fmt.Printf("%d CPUs\n%-8s %10s %8s\n", runtime.NumCPU(), "workers", "wall", "speedup")
	var base time.Duration
	for _, w := range strings.Split(*workersFlag, ",") {
		workers, _ := strconv.Atoi(w)
		st := &store{pending: map[string]media.PendingVideo{}}
		for i := range *n {
			id := strconv.Itoa(i)
			st.pending[id] = media.PendingVideo{ID: id, Fingerprint: "fp" + id, RelPath: fmt.Sprintf("v%02d.mp4", i)}
		}
		cache, _ := os.MkdirTemp("", "extractbench-cache")
		e := &extractor.Extractor{Store: st, Tools: tools, MediaDir: dir, CacheDir: cache, Workers: workers}
		start := time.Now()
		if _, err := e.Round(context.Background()); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		d := time.Since(start)
		os.RemoveAll(cache)
		if base == 0 {
			base = d
		}
		fmt.Printf("%-8d %10s %7.2fx\n", workers, d.Round(time.Millisecond), float64(base)/float64(d))
	}
}
