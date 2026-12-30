package postgres

import (
	"context"
	"encoding/json"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// PendingStoryboards returns videos with current metadata whose seek thumbnails are missing,
// stale, or failed fewer than maxAttempts times for this version of the file.
func (r *MediaRepo) PendingStoryboards(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error) {
	return r.pendingDerived(ctx, `
		(vm.storyboard_source_mod_time is distinct from m.mod_time
		 or (vm.storyboard_path is null and vm.storyboard_attempts < $2))`, limit, maxAttempts)
}

func (r *MediaRepo) SetStoryboard(ctx context.Context, mediaID, relPath string, s media.Storyboard, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	layout, err := json.Marshal(s)
	if err != nil {
		return err
	}
	_, err = r.db.ExecContext(ctx, `update video_metadata set storyboard_path = $2, storyboard = $3::jsonb,
		storyboard_source_mod_time = $4, storyboard_attempts = 0, storyboard_error = null where media_id = $1`,
		id, relPath, string(layout), sourceMod)
	return err
}

func (r *MediaRepo) RecordStoryboardFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	if len(msg) > 2000 {
		msg = msg[:2000]
	}
	_, err = r.db.ExecContext(ctx, `update video_metadata set
		storyboard_attempts = case when storyboard_source_mod_time is not distinct from $3 then storyboard_attempts + 1 else 1 end,
		storyboard_path = null, storyboard = null, storyboard_error = $2, storyboard_source_mod_time = $3
		where media_id = $1`, id, msg, sourceMod)
	return err
}
