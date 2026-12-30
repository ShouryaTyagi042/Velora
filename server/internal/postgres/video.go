package postgres

import (
	"context"
	"strconv"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// PendingVideos returns visible videos whose metadata is missing, older than the file, or
// failed fewer than maxAttempts times for this version of the file. Newest first, so a fresh
// import gets thumbnails before the back catalogue.
func (r *MediaRepo) PendingVideos(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error) {
	rows, err := r.db.QueryContext(ctx, `
		select m.id, m.fingerprint, m.rel_path, m.mod_time
		from media m
		left join video_metadata vm on vm.media_id = m.id
		where m.kind = 'video' and m.missing_since is null and m.binned_at is null
		  and (vm.media_id is null
		       or vm.source_mod_time is distinct from m.mod_time
		       or (vm.extracted_at is null and vm.attempts < $2))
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
		if err := rows.Scan(&id, &p.Fingerprint, &p.RelPath, &p.ModTime); err != nil {
			return nil, err
		}
		p.ID = strconv.FormatInt(id, 10)
		out = append(out, p)
	}
	return out, rows.Err()
}

// SetVideoMetadata records a successful extraction for the given version of the file.
func (r *MediaRepo) SetVideoMetadata(ctx context.Context, mediaID string, v media.VideoMeta, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	_, err = r.db.ExecContext(ctx, `
		insert into video_metadata (media_id, duration_ms, width, height, codec, fps, thumbnail_path,
		                            extracted_at, attempts, last_error, source_mod_time)
		values ($1, $2, nullif($3, 0), nullif($4, 0), nullif($5, ''), nullif($6, 0), nullif($7, ''), now(), 0, null, $8)
		on conflict (media_id) do update set
			duration_ms = excluded.duration_ms, width = excluded.width, height = excluded.height,
			codec = excluded.codec, fps = excluded.fps, thumbnail_path = excluded.thumbnail_path,
			extracted_at = excluded.extracted_at, attempts = 0, last_error = null,
			source_mod_time = excluded.source_mod_time`,
		id, v.DurationMs, v.Width, v.Height, v.Codec, v.FPS, v.ThumbPath, sourceMod)
	return err
}

// RecordVideoFailure counts a failed attempt. Attempts reset when the file changes.
func (r *MediaRepo) RecordVideoFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	if len(msg) > 2000 {
		msg = msg[:2000]
	}
	_, err = r.db.ExecContext(ctx, `
		insert into video_metadata (media_id, attempts, last_error, source_mod_time) values ($1, 1, $2, $3)
		on conflict (media_id) do update set
			attempts = case when video_metadata.source_mod_time is not distinct from excluded.source_mod_time
			                then video_metadata.attempts + 1 else 1 end,
			last_error = excluded.last_error,
			source_mod_time = excluded.source_mod_time,
			extracted_at = case when video_metadata.source_mod_time is not distinct from excluded.source_mod_time
			                    then video_metadata.extracted_at else null end`,
		id, msg, sourceMod)
	return err
}
