package extractor

import (
	"context"
	"fmt"
	"path"
	"path/filepath"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/ffmpeg"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// StoryboardPath is where a video's seek thumbnails live, relative to the cache dir.
func StoryboardPath(fingerprint string) string {
	return path.Join("storyboards", fingerprint+".jpg")
}

type StoryboardStore interface {
	PendingStoryboards(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error)
	SetStoryboard(ctx context.Context, mediaID, relPath string, s media.Storyboard, sourceMod time.Time) error
	RecordStoryboardFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error
}

type StoryboardTool interface {
	Storyboard(ctx context.Context, src, dst string, d time.Duration) (ffmpeg.Sheet, error)
}

// StoryboardStage makes each video's sheet of seek-bar thumbnails.
func StoryboardStage(store StoryboardStore, tool StoryboardTool, mediaDir, cacheDir string, maxAttempts int) Stage {
	return Stage{
		Name: "storyboard",
		Pending: func(ctx context.Context, limit int) ([]media.PendingVideo, error) {
			return store.PendingStoryboards(ctx, limit, maxAttempts)
		},
		Process: func(ctx context.Context, p media.PendingVideo) error {
			rel := StoryboardPath(p.Fingerprint)
			src := filepath.Join(mediaDir, filepath.FromSlash(p.RelPath))
			s, err := tool.Storyboard(ctx, src, filepath.Join(cacheDir, filepath.FromSlash(rel)), time.Duration(p.DurationMs)*time.Millisecond)
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if err != nil {
				if rerr := store.RecordStoryboardFailure(ctx, p.ID, err.Error(), p.ModTime); rerr != nil {
					return rerr
				}
				return fmt.Errorf("storyboard %s: %w", p.RelPath, err)
			}
			return store.SetStoryboard(ctx, p.ID, rel, media.Storyboard{IntervalMs: s.Interval.Milliseconds(), Count: s.Count,
				Columns: s.Columns, Rows: s.Rows, TileWidth: s.TileWidth, TileHeight: s.TileHeight}, p.ModTime)
		},
	}
}
