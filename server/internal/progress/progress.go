// Package progress is where a user is in a video or a comic, and when that counts as finished.
package progress

import (
	"context"
	"errors"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Progress is one (user, item) row.
type Progress = media.Progress

// ErrNotFound: the user never started this item.
var ErrNotFound = errors.New("progress: not found")

// VideoCompleted: the credits count as the end. Within 5% of the end (at least 30 s, at most
// 5 min) is finished, so a film stopped during the credits leaves Continue Watching.
func VideoCompleted(positionMs, durationMs int64) bool {
	if durationMs <= 0 {
		return false
	}
	tail := min(max(durationMs/20, 30_000), 300_000)
	return positionMs >= durationMs-tail
}

// ComicCompleted: the last page was reached.
func ComicCompleted(page, pageCount int) bool {
	return pageCount > 0 && page >= pageCount
}

// Store persists progress per user.
type Store interface {
	// PutVideo / PutComic apply the update only if at is newer than the stored row, and
	// return the row as it stands afterwards (applied or not): replays are harmless.
	PutVideo(ctx context.Context, userID int64, mediaID string, positionMs, durationMs int64, at time.Time) (Progress, error)
	PutComic(ctx context.Context, userID int64, mediaID string, page, pageCount int, at time.Time) (Progress, error)
	Get(ctx context.Context, userID int64, mediaID string) (Progress, error)
	// ForMedia returns the rows for the given items that have one.
	ForMedia(ctx context.Context, userID int64, mediaIDs []string) (map[string]Progress, error)
	// Continue returns unfinished rows of one kind, most recently updated first.
	Continue(ctx context.Context, userID int64, kind media.Kind, limit int) ([]Progress, error)
}
