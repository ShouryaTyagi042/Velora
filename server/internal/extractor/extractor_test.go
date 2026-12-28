package extractor

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/ffmpeg"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

type fakeStore struct {
	mu       sync.Mutex
	pending  map[string]media.PendingVideo
	done     map[string]media.VideoMeta
	failures map[string]int
}

func newFakeStore(n int) *fakeStore {
	s := &fakeStore{pending: map[string]media.PendingVideo{}, done: map[string]media.VideoMeta{}, failures: map[string]int{}}
	for i := range n {
		id := string(rune('a' + i))
		s.pending[id] = media.PendingVideo{ID: id, Fingerprint: "fp" + id, RelPath: "movies/" + id + ".mp4"}
	}
	return s
}

func (s *fakeStore) PendingVideos(ctx context.Context, limit, max int) ([]media.PendingVideo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []media.PendingVideo
	for id, p := range s.pending {
		if s.failures[id] < max && len(out) < limit {
			out = append(out, p)
		}
	}
	return out, nil
}

func (s *fakeStore) SetVideoMetadata(ctx context.Context, id string, v media.VideoMeta, _ time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.pending, id)
	s.done[id] = v
	return nil
}

func (s *fakeStore) RecordVideoFailure(ctx context.Context, id, msg string, _ time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.failures[id]++
	return nil
}

type fakeTools struct {
	active, peak atomic.Int32
	failFor      string
	delay        time.Duration
}

func (f *fakeTools) Probe(ctx context.Context, path string) (ffmpeg.Probe, error) {
	n := f.active.Add(1)
	defer f.active.Add(-1)
	for {
		p := f.peak.Load()
		if n <= p || f.peak.CompareAndSwap(p, n) {
			break
		}
	}
	select {
	case <-time.After(f.delay):
	case <-ctx.Done():
		return ffmpeg.Probe{}, ctx.Err()
	}
	if filepath.Base(path) == f.failFor {
		return ffmpeg.Probe{}, errors.New("moov atom not found")
	}
	return ffmpeg.Probe{Duration: 10 * time.Second, Width: 2, Height: 2, Codec: "h264", FPS: 24}, nil
}

func (f *fakeTools) Thumbnail(ctx context.Context, src, dst string, at time.Duration, w int) error {
	if at != time.Second {
		return errors.New("thumbnail not at 10%")
	}
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	return os.WriteFile(dst, []byte("jpg"), 0o644)
}

func TestRoundBoundsConcurrencyAndRetries(t *testing.T) {
	store := newFakeStore(12)
	tools := &fakeTools{failFor: "c.mp4", delay: 10 * time.Millisecond}
	e := &Extractor{Store: store, Tools: tools, MediaDir: "/lib", CacheDir: t.TempDir(), Workers: 3, MaxAttempts: 2}

	if _, err := e.Round(context.Background()); err != nil {
		t.Fatal(err)
	}
	if got := tools.peak.Load(); got > 3 || got < 2 {
		t.Errorf("peak concurrency = %d; want ≤ 3 (and actually parallel)", got)
	}
	if len(store.done) != 11 || store.failures["c"] != 2 {
		t.Fatalf("done=%d failures=%v", len(store.done), store.failures)
	}
	if store.done["a"].ThumbPath != "thumbs/fpa.jpg" || store.done["a"].DurationMs != 10000 {
		t.Errorf("meta = %+v", store.done["a"])
	}
}

func TestCancelStopsRoundWithoutCountingAttempts(t *testing.T) {
	store := newFakeStore(20)
	tools := &fakeTools{delay: time.Second}
	e := &Extractor{Store: store, Tools: tools, MediaDir: "/lib", CacheDir: t.TempDir(), Workers: 4}
	ctx, cancel := context.WithCancel(context.Background())
	go func() { time.Sleep(50 * time.Millisecond); cancel() }()
	start := time.Now()
	_, err := e.Round(ctx)
	if !errors.Is(err, context.Canceled) || time.Since(start) > 500*time.Millisecond {
		t.Fatalf("err=%v after %v", err, time.Since(start))
	}
	if len(store.failures) != 0 {
		t.Fatalf("cancellation counted as failures: %v", store.failures)
	}
}

func TestLowDiskPausesWithoutFailures(t *testing.T) {
	store := newFakeStore(3)
	free := uint64(10)
	e := &Extractor{Store: store, Tools: &fakeTools{}, MediaDir: "/lib", CacheDir: t.TempDir(), Workers: 2,
		MinFreeBytes: 100, FreeBytes: func() (uint64, error) { return free, nil }}
	n, err := e.Round(context.Background())
	if err != nil || n != 0 || !e.Paused.Load() || len(store.failures) != 0 {
		t.Fatalf("low disk: n=%d err=%v paused=%v failures=%v", n, err, e.Paused.Load(), store.failures)
	}
	free = 1000
	if n, _ := e.Round(context.Background()); n != 3 || e.Paused.Load() {
		t.Fatalf("after freeing space: n=%d paused=%v", n, e.Paused.Load())
	}
}
