package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// The bin holds what the owner threw away and whose file is still there.
const inBin = `m.owner_id = $1 and m.binned_at is not null and m.missing_since is null`

func (r *MediaRepo) MoveToBin(ctx context.Context, owner int64, mediaID string) error {
	return r.setBinned(ctx, owner, mediaID, `coalesce(binned_at, now())`)
}

func (r *MediaRepo) Restore(ctx context.Context, owner int64, mediaID string) error {
	return r.setBinned(ctx, owner, mediaID, `null`)
}

func (r *MediaRepo) setBinned(ctx context.Context, owner int64, mediaID, value string) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	var kind media.Kind
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		err := tx.QueryRowContext(ctx, `select kind from media where id = $1 and owner_id = $2 and missing_since is null for update`,
			id, owner).Scan(&kind)
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("media %d: %w", id, media.ErrNotFound)
		}
		if err != nil {
			return err
		}
		if kind != media.KindVideo {
			return media.ErrNotVideo
		}
		_, err = tx.ExecContext(ctx, `update media set binned_at = `+value+` where id = $1`, id)
		return err
	})
}

func (r *MediaRepo) ListBin(ctx context.Context, owner int64) ([]media.Media, error) {
	rows, err := r.db.QueryContext(ctx, selectMedia("")+` where `+inBin+` order by m.binned_at desc, m.id desc`, owner)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []media.Media{}
	for rows.Next() {
		m, err := scanMedia(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (r *MediaRepo) GetBinned(ctx context.Context, owner int64, mediaID string) (media.Media, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return media.Media{}, err
	}
	m, err := scanMedia(r.db.QueryRowContext(ctx, selectMedia("")+` where `+inBin+` and m.id = $2`, owner, id))
	if errors.Is(err, sql.ErrNoRows) {
		return media.Media{}, fmt.Errorf("binned media %s: %w", mediaID, media.ErrNotFound)
	}
	return m, err
}

// Purge holds the row's lock while remove runs, so a restore can't slip in between the check
// and the file going. Metadata, actor links, progress and shorts cascade with the row.
func (r *MediaRepo) Purge(ctx context.Context, owner int64, mediaID string, remove func(relPath string) error) ([]string, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return nil, err
	}
	var cached []string
	err = inTx(ctx, r.db, func(tx *sql.Tx) error {
		var relPath string
		err := tx.QueryRowContext(ctx, `select m.rel_path from media m where `+inBin+` and m.id = $2 for update`, owner, id).Scan(&relPath)
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("binned media %d: %w", id, media.ErrNotFound)
		}
		if err != nil {
			return err
		}
		rows, err := tx.QueryContext(ctx, `
			select p from video_metadata, unnest(array[thumbnail_path, preview_path, storyboard_path]) p
			where media_id = $1 and p is not null
			union all
			select path from video_shorts where media_id = $1
			union all
			select path from actor_faces where media_id = $1`, id)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var p string
			if err := rows.Scan(&p); err != nil {
				return err
			}
			cached = append(cached, p)
		}
		if err := rows.Err(); err != nil {
			return err
		}
		// The row goes first: if that fails the file is untouched, and if the file can't be
		// removed the row comes back with the rollback.
		if _, err := tx.ExecContext(ctx, `delete from media where id = $1`, id); err != nil {
			return err
		}
		return remove(relPath)
	})
	if err != nil {
		return nil, err
	}
	return cached, nil
}
