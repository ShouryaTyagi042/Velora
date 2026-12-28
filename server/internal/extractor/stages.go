package extractor

import (
	"context"
	"fmt"
	"log/slog"
	"path"
	"path/filepath"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Stage is a derived artifact produced per video after metadata exists (preview montage,
// shorts clips). Pending lists what needs (re)doing; Process makes it and records the outcome
// (success or a counted failure) itself. Stages run after the metadata step in every round,
// through the same bounded workers.
type Stage struct {
	Name    string
	Pending func(ctx context.Context, limit int) ([]media.PendingVideo, error)
	Process func(ctx context.Context, p media.PendingVideo) error
}

// PreviewPath is where a video's long-press preview lives, relative to the cache dir.
func PreviewPath(fingerprint string) string { return path.Join("previews", fingerprint+".mp4") }

// PreviewStore records preview outcomes.
type PreviewStore interface {
	PendingPreviews(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error)
	SetPreview(ctx context.Context, mediaID, relPath string, sourceMod time.Time) error
	RecordPreviewFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error
}

// PreviewTool makes one preview file.
type PreviewTool interface {
	Preview(ctx context.Context, src, dst string, d time.Duration) error
}

// PreviewStage builds the long-press montage for each video (ADR 011).
func PreviewStage(store PreviewStore, tool PreviewTool, mediaDir, cacheDir string, maxAttempts int) Stage {
	return Stage{
		Name: "preview",
		Pending: func(ctx context.Context, limit int) ([]media.PendingVideo, error) {
			return store.PendingPreviews(ctx, limit, maxAttempts)
		},
		Process: func(ctx context.Context, p media.PendingVideo) error {
			rel := PreviewPath(p.Fingerprint)
			src := filepath.Join(mediaDir, filepath.FromSlash(p.RelPath))
			err := tool.Preview(ctx, src, filepath.Join(cacheDir, filepath.FromSlash(rel)), time.Duration(p.DurationMs)*time.Millisecond)
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if err != nil {
				if rerr := store.RecordPreviewFailure(ctx, p.ID, err.Error(), p.ModTime); rerr != nil {
					return rerr
				}
				return fmt.Errorf("preview %s: %w", p.RelPath, err)
			}
			return store.SetPreview(ctx, p.ID, rel, p.ModTime)
		},
	}
}

// runStages runs every stage until it has no pending work, through e.Workers goroutines each.
func (e *Extractor) runStages(ctx context.Context) {
	for _, st := range e.Stages {
		var job interface {
			Add(int)
			SetTotal(int)
			Finish(any, error)
		}
		total, start := 0, time.Now()
		for ctx.Err() == nil {
			pending, err := st.Pending(ctx, e.Batch)
			if err != nil {
				slog.Error("stage pending", "stage", st.Name, "err", err)
				break
			}
			if len(pending) == 0 {
				break
			}
			if job == nil && e.Jobs != nil {
				job = e.Jobs.Track(st.Name)
			}
			if job != nil {
				job.SetTotal(total + len(pending))
			}
			done := e.fanOut(ctx, pending, func(p media.PendingVideo) bool {
				if err := st.Process(ctx, p); err != nil {
					if ctx.Err() == nil {
						slog.Warn("stage item failed", "stage", st.Name, "id", p.ID, "err", err)
					}
					return ctx.Err() == nil // a recorded failure still counts as handled
				}
				if job != nil {
					job.Add(1)
				}
				return true
			})
			total += done
			if done == 0 {
				break
			}
		}
		if job != nil {
			job.Finish(map[string]int{"items": total}, ctx.Err())
		}
		if total > 0 {
			slog.Info("stage done", "stage", st.Name, "items", total, "duration_ms", time.Since(start).Milliseconds())
		}
	}
}
