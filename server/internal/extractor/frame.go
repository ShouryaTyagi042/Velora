package extractor

import (
	"context"
	"path/filepath"
	"time"
)

// Frames takes single pictures out of videos when asked, rather than in rounds.
type Frames struct {
	Tools    Tools
	MediaDir string // absolute library root
	CacheDir string // absolute cache root
}

// FrameWidth is wide enough for an actor's picture across a phone.
const FrameWidth = 960

// Frame writes the video's picture at `at` to rel, a path relative to the cache dir.
func (f Frames) Frame(ctx context.Context, relPath, rel string, at time.Duration) error {
	return f.Tools.Thumbnail(ctx, filepath.Join(f.MediaDir, filepath.FromSlash(relPath)),
		filepath.Join(f.CacheDir, filepath.FromSlash(rel)), at, FrameWidth)
}
