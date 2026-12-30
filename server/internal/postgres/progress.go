package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
)

// ProgressRepo implements progress.Store.
type ProgressRepo struct{ db *sql.DB }

func NewProgressRepo(db *sql.DB) *ProgressRepo { return &ProgressRepo{db: db} }

func (r *ProgressRepo) PutVideo(ctx context.Context, userID int64, mediaID string, pos, dur int64, at time.Time) (progress.Progress, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return progress.Progress{}, err
	}
	_, err = r.db.ExecContext(ctx, `
		insert into watch_progress (user_id, media_id, position_ms, duration_ms, completed, updated_at)
		values ($1, $2, $3, $4, $5, $6)
		on conflict (user_id, media_id) do update set
			position_ms = excluded.position_ms, duration_ms = excluded.duration_ms,
			completed = excluded.completed, updated_at = excluded.updated_at
		where watch_progress.updated_at < excluded.updated_at`,
		userID, id, pos, dur, progress.VideoCompleted(pos, dur), at)
	if err != nil {
		return progress.Progress{}, fkNotFound(err, mediaID)
	}
	return r.Get(ctx, userID, mediaID)
}

func (r *ProgressRepo) PutComic(ctx context.Context, userID int64, mediaID string, page, pageCount int, at time.Time) (progress.Progress, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return progress.Progress{}, err
	}
	_, err = r.db.ExecContext(ctx, `
		insert into reading_progress (user_id, media_id, page, page_count, completed, updated_at)
		values ($1, $2, $3, $4, $5, $6)
		on conflict (user_id, media_id) do update set
			page = excluded.page, page_count = excluded.page_count,
			completed = excluded.completed, updated_at = excluded.updated_at
		where reading_progress.updated_at < excluded.updated_at`,
		userID, id, page, pageCount, progress.ComicCompleted(page, pageCount), at)
	if err != nil {
		return progress.Progress{}, fkNotFound(err, mediaID)
	}
	return r.Get(ctx, userID, mediaID)
}

// fkNotFound turns "the media row doesn't exist" (a foreign-key violation) into ErrNotFound.
func fkNotFound(err error, mediaID string) error {
	if isForeignKeyViolation(err) {
		return fmt.Errorf("media %s: %w", mediaID, media.ErrNotFound)
	}
	return err
}

// One query over both tables; a media id is a video or a comic, never both.
const progressColumns = `select media_id, kind, position_ms, duration_ms, page, page_count, completed, updated_at from (
	select user_id, media_id, 'video' as kind, position_ms, duration_ms, null::int as page, null::int as page_count, completed, updated_at
	from watch_progress
	union all
	select user_id, media_id, 'comic', null, null, page, page_count, completed, updated_at
	from reading_progress) p`

func scanProgress(row scanner) (progress.Progress, error) {
	var (
		p        progress.Progress
		id       int64
		pos, dur sql.NullInt64
		pg, pc   sql.NullInt64
	)
	if err := row.Scan(&id, &p.Kind, &pos, &dur, &pg, &pc, &p.Completed, &p.UpdatedAt); err != nil {
		return p, err
	}
	p.MediaID = strconv.FormatInt(id, 10)
	p.PositionMs, p.DurationMs, p.Page, p.PageCount = pos.Int64, dur.Int64, int(pg.Int64), int(pc.Int64)
	p.UpdatedAt = p.UpdatedAt.UTC()
	return p, nil
}

func (r *ProgressRepo) Get(ctx context.Context, userID int64, mediaID string) (progress.Progress, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return progress.Progress{}, progress.ErrNotFound
	}
	p, err := scanProgress(r.db.QueryRowContext(ctx, progressColumns+` where user_id = $1 and media_id = $2`, userID, id))
	if errors.Is(err, sql.ErrNoRows) {
		return p, progress.ErrNotFound
	}
	return p, err
}

func (r *ProgressRepo) ForMedia(ctx context.Context, userID int64, mediaIDs []string) (map[string]progress.Progress, error) {
	ids := make([]int64, 0, len(mediaIDs))
	for _, s := range mediaIDs {
		if n, err := strconv.ParseInt(s, 10, 64); err == nil {
			ids = append(ids, n)
		}
	}
	out := make(map[string]progress.Progress, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.QueryContext(ctx, progressColumns+` where user_id = $1 and media_id = any($2)`, userID, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		p, err := scanProgress(rows)
		if err != nil {
			return nil, err
		}
		out[p.MediaID] = p
	}
	return out, rows.Err()
}

func (r *ProgressRepo) Continue(ctx context.Context, userID int64, kind media.Kind, limit int) ([]progress.Progress, error) {
	// One table per kind so the partial (user_id, updated_at desc) index serves the
	// "where not completed order by updated_at desc limit n" directly. Missing media, and media
	// that is no longer the user's, drop out.
	q := `select w.media_id, 'video', w.position_ms, w.duration_ms, null::int, null::int, w.completed, w.updated_at
		from watch_progress w join media m on m.id = w.media_id and m.owner_id = w.user_id and m.missing_since is null and m.binned_at is null
		where w.user_id = $1 and not w.completed
		order by w.updated_at desc limit $2`
	if kind == media.KindComic {
		q = `select rp.media_id, 'comic', null::bigint, null::bigint, rp.page, rp.page_count, rp.completed, rp.updated_at
		from reading_progress rp join media m on m.id = rp.media_id and m.owner_id = rp.user_id and m.missing_since is null and m.binned_at is null
		where rp.user_id = $1 and not rp.completed
		order by rp.updated_at desc limit $2`
	}
	rows, err := r.db.QueryContext(ctx, q, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []progress.Progress{}
	for rows.Next() {
		p, err := scanProgress(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
