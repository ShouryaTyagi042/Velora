// Package extractor fills video metadata and thumbnails in the background, in bounded rounds.
//
// A round fetches the pending videos and runs them through N workers (a channel and a
// WaitGroup, not a shared pool: a scan job that submitted into the same pool it waits on
// could deadlock — ADR 010). Rounds start when woken (after a scan) and on a slow fallback
// tick, never more than one at a time. Cancelling the context kills in-flight ffmpeg children
// and the round returns; nothing half-written is left behind (temp file + rename).
package extractor

import (
	"context"
	"fmt"
	"log/slog"
	"path"
	"path/filepath"
	"sync"
	"sync/atomic"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/ffmpeg"
	"github.com/ShouryaTyagi042/Velora/server/internal/jobs"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Tools is the subset of ffmpeg.Tools the extractor uses; tests substitute a fake.
type Tools interface {
	Probe(ctx context.Context, path string) (ffmpeg.Probe, error)
	Thumbnail(ctx context.Context, src, dst string, at time.Duration, width int) error
}

// Store is where pending work comes from and results go.
type Store interface {
	PendingVideos(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error)
	SetVideoMetadata(ctx context.Context, mediaID string, v media.VideoMeta, sourceMod time.Time) error
	RecordVideoFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error
}

// Extractor owns the background loop.
type Extractor struct {
	Store    Store
	Tools    Tools
	MediaDir string // absolute library root (ffmpeg opens files itself)
	CacheDir string // absolute cache root; thumbnails go to thumbs/

	Workers     int           // concurrency; 4 measured best on an M-series Mac (ADR 010)
	MaxAttempts int           // per file version
	Fallback    time.Duration // safety-net interval for a round with no wake-up
	ThumbWidth  int
	Batch       int

	// AfterItem, if set, is called after each successful item (M14 hooks previews/shorts here).
	AfterItem func(ctx context.Context, p media.PendingVideo, meta media.VideoMeta)
	// Jobs, if set, shows each round that finds work as an "extract" job with progress.
	Jobs *jobs.Registry
	// Stages run after metadata in every round (previews, shorts).
	Stages []Stage
	// MinFreeBytes pauses generation while the cache disk has less free space than this
	// (FreeBytes reports it). Pending work simply waits; nothing is counted as failed.
	MinFreeBytes uint64
	FreeBytes    func() (uint64, error)
	Paused       atomic.Bool

	wake chan struct{}
	once sync.Once

	// Counters for /metrics.
	Done, Failed atomic.Int64
	running      atomic.Bool
}

func (e *Extractor) init() {
	e.once.Do(func() {
		e.wake = make(chan struct{}, 1)
		if e.Workers <= 0 {
			e.Workers = 4
		}
		if e.MaxAttempts <= 0 {
			e.MaxAttempts = 3
		}
		if e.Fallback <= 0 {
			e.Fallback = time.Minute
		}
		if e.ThumbWidth <= 0 {
			e.ThumbWidth = 640
		}
		if e.Batch <= 0 {
			e.Batch = 200
		}
	})
}

// Wake asks for a round soon. It never blocks: a pending wake-up already covers this one.
func (e *Extractor) Wake() {
	e.init()
	select {
	case e.wake <- struct{}{}:
	default:
	}
}

// Running reports whether a round is in progress.
func (e *Extractor) Running() bool { return e.running.Load() }

// Run loops until ctx is cancelled, running a round on each wake-up or fallback tick.
func (e *Extractor) Run(ctx context.Context) {
	e.init()
	t := time.NewTicker(e.Fallback)
	defer t.Stop()
	e.Wake() // catch up on anything left from the last run
	for {
		select {
		case <-ctx.Done():
			return
		case <-e.wake:
		case <-t.C:
		}
		if _, err := e.Round(ctx); err != nil && ctx.Err() == nil {
			slog.Error("extraction round", "err", err)
		}
	}
}

// Round processes pending videos until none are left (or ctx ends). It returns how many it
// handled. Safe to call directly (tests, benchmarks).
func (e *Extractor) Round(ctx context.Context) (int, error) {
	e.init()
	e.running.Store(true)
	defer e.running.Store(false)

	if e.FreeBytes != nil && e.MinFreeBytes > 0 {
		free, err := e.FreeBytes()
		if err == nil && free < e.MinFreeBytes {
			if !e.Paused.Swap(true) {
				slog.Warn("generation paused: cache disk nearly full", "free_bytes", free, "min_free_bytes", e.MinFreeBytes)
			}
			return 0, nil
		}
		if e.Paused.Swap(false) {
			slog.Info("generation resumed", "free_bytes", free)
		}
	}

	total := 0
	start := time.Now()
	var job *jobs.Job
	finish := func(err error) {
		if job != nil {
			job.Finish(map[string]int{"items": total}, err)
		}
	}
	for {
		pending, err := e.Store.PendingVideos(ctx, e.Batch, e.MaxAttempts)
		if err != nil {
			finish(err)
			return total, err
		}
		if len(pending) == 0 {
			break
		}
		if job == nil && e.Jobs != nil {
			job = e.Jobs.Track("extract")
		}
		if job != nil {
			job.SetTotal(total + len(pending))
		}
		processed := e.runBatch(ctx, pending, job)
		total += processed
		if ctx.Err() != nil {
			finish(ctx.Err())
			return total, ctx.Err()
		}
		if processed == 0 {
			break // every item failed to record: don't spin on the same batch
		}
	}
	finish(nil)
	e.runStages(ctx)
	if total > 0 {
		slog.Info("extraction round done", "items", total, "workers", e.Workers, "duration_ms", time.Since(start).Milliseconds())
	}
	return total, nil
}

// runBatch extracts a batch with e.Workers goroutines.
func (e *Extractor) runBatch(ctx context.Context, batch []media.PendingVideo, job *jobs.Job) int {
	return e.fanOut(ctx, batch, func(p media.PendingVideo) bool {
		ok := e.one(ctx, p)
		if ok && job != nil {
			job.Add(1)
		}
		return ok
	})
}

// fanOut runs fn over items with e.Workers goroutines and waits for all of them. It returns
// how many fn reported as handled.
func (e *Extractor) fanOut(ctx context.Context, items []media.PendingVideo, fn func(media.PendingVideo) bool) int {
	work := make(chan media.PendingVideo)
	var (
		wg        sync.WaitGroup
		processed atomic.Int64
	)
	for range min(e.Workers, len(items)) {
		wg.Go(func() {
			for p := range work {
				if fn(p) {
					processed.Add(1)
				}
			}
		})
	}
feed:
	for _, p := range items {
		select {
		case work <- p: // blocks while every worker is busy: that's the backpressure
		case <-ctx.Done():
			break feed
		}
	}
	close(work)
	wg.Wait()
	return int(processed.Load())
}

// ThumbPath is where a video's thumbnail lives, relative to the cache dir.
func ThumbPath(fingerprint string) string { return path.Join("thumbs", fingerprint+".jpg") }

// one extracts a single video. It reports whether the outcome was recorded.
func (e *Extractor) one(ctx context.Context, p media.PendingVideo) bool {
	src := filepath.Join(e.MediaDir, filepath.FromSlash(p.RelPath))
	meta, err := e.extract(ctx, src, p)
	if ctx.Err() != nil {
		return false // shutting down: not the file's fault, don't count an attempt
	}
	if err != nil {
		e.Failed.Add(1)
		slog.Warn("extraction failed", "id", p.ID, "path", p.RelPath, "err", err)
		if rerr := e.Store.RecordVideoFailure(ctx, p.ID, err.Error(), p.ModTime); rerr != nil {
			slog.Error("record failure", "id", p.ID, "err", rerr)
			return false
		}
		return true
	}
	if err := e.Store.SetVideoMetadata(ctx, p.ID, meta, p.ModTime); err != nil {
		slog.Error("save metadata", "id", p.ID, "err", err)
		return false
	}
	e.Done.Add(1)
	if e.AfterItem != nil {
		e.AfterItem(ctx, p, meta)
	}
	return true
}

func (e *Extractor) extract(ctx context.Context, src string, p media.PendingVideo) (media.VideoMeta, error) {
	pr, err := e.Tools.Probe(ctx, src)
	if err != nil {
		return media.VideoMeta{}, fmt.Errorf("probe: %w", err)
	}
	meta := media.VideoMeta{DurationMs: pr.Duration.Milliseconds(), Width: pr.Width, Height: pr.Height, Codec: pr.Codec, FPS: pr.FPS}
	rel := ThumbPath(p.Fingerprint)
	// 10% in: past black leaders and logos, well before anything that matters.
	if err := e.Tools.Thumbnail(ctx, src, filepath.Join(e.CacheDir, filepath.FromSlash(rel)), pr.Duration/10, e.ThumbWidth); err != nil {
		if ctx.Err() != nil {
			return meta, err
		}
		slog.Warn("thumbnail failed; metadata kept", "id", p.ID, "err", err)
		return meta, nil // a missing thumbnail isn't worth failing the duration over
	}
	meta.ThumbPath = rel
	return meta, nil
}
