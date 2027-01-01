package extractor

import (
	"context"
	"fmt"
	"path"
	"path/filepath"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/shorts"
)

// ShortPath is where clip n of a video lives, relative to the cache dir.
func ShortPath(fingerprint string, n int) string {
	return path.Join("shorts", fingerprint, fmt.Sprintf("%d.mp4", n))
}

type ShortsStore interface {
	PendingShorts(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error)
	SetShorts(ctx context.Context, mediaID string, clips []shorts.Generated, sourceMod time.Time) error
	RecordShortsFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error
}

type ShortTool interface {
	Short(ctx context.Context, src, dst string, start, dur time.Duration) error
}

// ShortsStage cuts each video's K clips (ADR 015). All clips are made before the rows are
// swapped in, so the feed never points at a clip that doesn't exist yet.
func ShortsStage(store ShortsStore, tool ShortTool, mediaDir, cacheDir string, k int, clipMs int64, maxAttempts int) Stage {
	return Stage{
		Name: "shorts",
		Pending: func(ctx context.Context, limit int) ([]media.PendingVideo, error) {
			return store.PendingShorts(ctx, limit, maxAttempts)
		},
		Process: func(ctx context.Context, p media.PendingVideo) error {
			src := filepath.Join(mediaDir, filepath.FromSlash(p.RelPath))
			var made []shorts.Generated
			for _, c := range shorts.ClipStarts(p.DurationMs, k, clipMs, p.Anime) {
				rel := ShortPath(p.Fingerprint, c.N)
				err := tool.Short(ctx, src, filepath.Join(cacheDir, filepath.FromSlash(rel)),
					time.Duration(c.StartMs)*time.Millisecond, time.Duration(c.DurationMs)*time.Millisecond)
				if ctx.Err() != nil {
					return ctx.Err()
				}
				if err != nil {
					if rerr := store.RecordShortsFailure(ctx, p.ID, err.Error(), p.ModTime); rerr != nil {
						return rerr
					}
					return fmt.Errorf("short %d of %s: %w", c.N, p.RelPath, err)
				}
				made = append(made, shorts.Generated{Clip: c, Path: rel})
			}
			return store.SetShorts(ctx, p.ID, made, p.ModTime)
		},
	}
}
