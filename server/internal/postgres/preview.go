package postgres

import (
	"context"
	"strconv"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// PendingPreviews returns videos with current metadata whose preview is missing, stale, or
// failed fewer than maxAttempts times for this version of the file.
func (r *MediaRepo) PendingPreviews(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error) {
	return r.pendingDerived(ctx, `
		(vm.preview_source_mod_time is distinct from m.mod_time
		 or (vm.preview_path is null and vm.preview_attempts < $2))`, limit, maxAttempts)
}

// pendingDerived lists videos whose metadata is current (so duration is known) and that match cond.
func (r *MediaRepo) pendingDerived(ctx context.Context, cond string, limit, maxAttempts int) ([]media.PendingVideo, error) {
	rows, err := r.db.QueryContext(ctx, `
		select m.id, m.fingerprint, m.rel_path, m.mod_time, vm.duration_ms, m.anime
		from media m join video_metadata vm on vm.media_id = m.id
		where m.kind = 'video' and m.missing_since is null and m.binned_at is null
		  and vm.extracted_at is not null and vm.source_mod_time = m.mod_time and vm.duration_ms > 0
		  and `+cond+`
		order by m.added_at desc, m.id
		limit $1`, limit, maxAttempts)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []media.PendingVideo
	for rows.Next() {
		var (
			p  media.PendingVideo
			id int64
		)
		if err := rows.Scan(&id, &p.Fingerprint, &p.RelPath, &p.ModTime, &p.DurationMs, &p.Anime); err != nil {
			return nil, err
		}
		p.ID = strconv.FormatInt(id, 10)
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *MediaRepo) SetPreview(ctx context.Context, mediaID, relPath string, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	_, err = r.db.ExecContext(ctx, `update video_metadata set preview_path = $2, preview_generated_at = now(),
		preview_source_mod_time = $3, preview_attempts = 0, preview_error = null where media_id = $1`, id, relPath, sourceMod)
	return err
}

func (r *MediaRepo) RecordPreviewFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	if len(msg) > 2000 {
		msg = msg[:2000]
	}
	_, err = r.db.ExecContext(ctx, `update video_metadata set
		preview_attempts = case when preview_source_mod_time is not distinct from $3 then preview_attempts + 1 else 1 end,
		preview_path = null, preview_error = $2, preview_source_mod_time = $3
		where media_id = $1`, id, msg, sourceMod)
	return err
}
