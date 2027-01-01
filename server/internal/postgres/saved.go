package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

func (r *MediaRepo) SetSaved(ctx context.Context, owner int64, mediaID string, list media.SavedList, on bool) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	col := map[media.SavedList]string{media.Favorites: "favorited_at", media.WatchLater: "watch_later_at"}[list]
	if col == "" {
		return fmt.Errorf("unknown list %q", list)
	}
	// Already on it: it keeps its time, and so its place.
	res, err := r.db.ExecContext(ctx, `update media set `+col+` = case when $3 then coalesce(`+col+`, now()) end
		where id = $1 and owner_id = $2 and missing_since is null and binned_at is null`, id, owner, on)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return errors.Join(err, fmt.Errorf("media %d: %w", id, media.ErrNotFound))
	}
	return nil
}

func (r *MediaRepo) ListTags(ctx context.Context, owner int64) ([]media.TagCount, error) {
	// A comic always has a picture: its first page.
	rows, err := r.db.QueryContext(ctx, `
		select t.name, count(*),
			(array_agg(m.id order by (m.id = t.cover_media_id) is true desc, m.added_at desc, m.id desc) filter (where m.kind = 'comic' or (vm.extracted_at is not null and vm.thumbnail_path <> '')))[1],
			(array_agg(m.mod_time order by (m.id = t.cover_media_id) is true desc, m.added_at desc, m.id desc) filter (where m.kind = 'comic' or (vm.extracted_at is not null and vm.thumbnail_path <> '')))[1],
			coalesce(bool_or(m.id = t.cover_media_id) filter (where vm.extracted_at is not null and vm.thumbnail_path <> ''), false)
		from tags t
		join media_tags mt on mt.tag_id = t.id
		join media m on m.id = mt.media_id and m.missing_since is null and m.binned_at is null
		left join video_metadata vm on vm.media_id = m.id
		where t.owner_id = $1 and m.owner_id = $1
		group by t.id, t.name
		order by lower(t.name)`, owner)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []media.TagCount{}
	for rows.Next() {
		var (
			t     media.TagCount
			cover sql.NullInt64
			mod   sql.NullTime
		)
		if err := rows.Scan(&t.Name, &t.Count, &cover, &mod, &t.CoverChosen); err != nil {
			return nil, err
		}
		if cover.Valid {
			t.Cover = &media.Portrait{MediaID: strconv.FormatInt(cover.Int64, 10), Version: media.Media{ModTime: mod.Time}.Version()}
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (r *MediaRepo) AddTag(ctx context.Context, owner int64, mediaID, name string) (media.Media, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return media.Media{}, err
	}
	err = inTx(ctx, r.db, func(tx *sql.Tx) error {
		if _, err := lockVisible(ctx, tx, owner, id); err != nil {
			return err
		}
		// The no-op update makes an existing tag come back too, spelled as it was first.
		var tag int64
		if err := tx.QueryRowContext(ctx, `insert into tags (owner_id, name) values ($1, $2)
			on conflict (owner_id, lower(name)) do update set name = tags.name returning id`, owner, name).Scan(&tag); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `insert into media_tags (media_id, tag_id) values ($1, $2) on conflict do nothing`, id, tag)
		return err
	})
	if err != nil {
		return media.Media{}, err
	}
	return r.Get(ctx, owner, mediaID)
}

func (r *MediaRepo) RemoveTag(ctx context.Context, owner int64, mediaID, name string) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		if _, err := lockVisible(ctx, tx, owner, id); err != nil {
			return err
		}
		// The lock keeps another request from tagging with it between the two statements below.
		var tag int64
		err := tx.QueryRowContext(ctx, `select id from tags where owner_id = $1 and lower(name) = lower($2) for update`, owner, name).Scan(&tag)
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("no tag %q: %w", name, media.ErrNotFound)
		}
		if err != nil {
			return err
		}
		res, err := tx.ExecContext(ctx, `delete from media_tags where media_id = $1 and tag_id = $2`, id, tag)
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil || n == 0 {
			return errors.Join(err, fmt.Errorf("media %d isn't tagged %q: %w", id, name, media.ErrNotFound))
		}
		// On nothing now: forget it, so the name can come back spelled another way.
		_, err = tx.ExecContext(ctx, `delete from tags where id = $1 and not exists (select 1 from media_tags where tag_id = $1)`, tag)
		return err
	})
}

func (r *MediaRepo) SetTagCover(ctx context.Context, owner int64, tag, mediaID string) error {
	var cover sql.NullInt64
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		if mediaID != "" {
			id, err := parseID(mediaID)
			if err != nil {
				return err
			}
			kind, err := lockVisible(ctx, tx, owner, id)
			if err != nil {
				return err
			}
			if kind != media.KindVideo {
				return media.ErrNotVideo
			}
			var picture bool
			err = tx.QueryRowContext(ctx, `select coalesce(vm.extracted_at is not null and vm.thumbnail_path <> '', false)
				from tags t join media_tags mt on mt.tag_id = t.id and mt.media_id = $3
				left join video_metadata vm on vm.media_id = mt.media_id
				where t.owner_id = $1 and lower(t.name) = lower($2)`, owner, tag, id).Scan(&picture)
			if errors.Is(err, sql.ErrNoRows) {
				return fmt.Errorf("media %d isn't tagged %q: %w", id, tag, media.ErrNotFound)
			}
			if err != nil {
				return err
			}
			if !picture {
				return media.ErrNoPicture
			}
			cover = sql.NullInt64{Int64: id, Valid: true}
		}
		res, err := tx.ExecContext(ctx, `update tags set cover_media_id = $3 where owner_id = $1 and lower(name) = lower($2)`, owner, tag, cover)
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil || n == 0 {
			return errors.Join(err, fmt.Errorf("no tag %q: %w", tag, media.ErrNotFound))
		}
		return nil
	})
}

func (r *MediaRepo) SetPortrait(ctx context.Context, owner int64, actor, mediaID string, keepPicture bool) error {
	if mediaID == "" {
		return r.clearPortrait(ctx, owner, actor)
	}
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		kind, err := lockVisible(ctx, tx, owner, id)
		if err != nil {
			return err
		}
		if kind != media.KindVideo {
			return media.ErrNotVideo
		}
		var (
			actorID int64
			picture bool
		)
		err = tx.QueryRowContext(ctx, `select a.id, coalesce(vm.extracted_at is not null and vm.thumbnail_path <> '', false)
			from actors a join media_actors ma on ma.actor_id = a.id and ma.media_id = $1
			left join video_metadata vm on vm.media_id = ma.media_id
			where a.name = $2`, id, actor).Scan(&actorID, &picture)
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("media %d has no actor %q: %w", id, actor, media.ErrNotFound)
		}
		if err != nil {
			return err
		}
		if !picture {
			return media.ErrNoPicture
		}
		var kept sql.NullInt64
		if keepPicture {
			// What stands for them now, by the rule of ListActors.
			err = tx.QueryRowContext(ctx, `select m.id from media m
				join media_actors ma on ma.media_id = m.id and ma.actor_id = $2
				join video_metadata vm on vm.media_id = m.id and vm.extracted_at is not null and vm.thumbnail_path <> ''
				left join actor_portraits ap on ap.owner_id = $1 and ap.actor_id = $2
				where m.owner_id = $1 and m.missing_since is null and m.binned_at is null
				  and m.anime = (select anime from media where id = $3)
				order by coalesce(m.id = ap.picture_media_id, false) desc, coalesce(m.id = ap.media_id, false) desc,
					(select count(*) from media_actors x where x.media_id = m.id), m.added_at, m.id
				limit 1`, owner, actorID, id).Scan(&kept)
			if err != nil {
				return err
			}
		}
		_, err = tx.ExecContext(ctx, `insert into actor_portraits (owner_id, actor_id, media_id, picture_media_id) values ($1, $2, $3, $4)
			on conflict (owner_id, actor_id) do update set media_id = excluded.media_id, picture_media_id = excluded.picture_media_id`,
			owner, actorID, id, kept)
		return err
	})
}

func (r *MediaRepo) clearPortrait(ctx context.Context, owner int64, actor string) error {
	return r.clearActor(ctx, "actor_portraits", owner, actor)
}

func (r *MediaRepo) ClearFace(ctx context.Context, owner int64, actor string) error {
	return r.clearActor(ctx, "actor_faces", owner, actor)
}

func (r *MediaRepo) SetFace(ctx context.Context, owner int64, actor string, f media.Face) error {
	id, err := parseID(f.MediaID)
	if err != nil {
		return err
	}
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		kind, err := lockVisible(ctx, tx, owner, id)
		if err != nil {
			return err
		}
		if kind != media.KindVideo {
			return media.ErrNotVideo
		}
		res, err := tx.ExecContext(ctx, `insert into actor_faces (owner_id, actor_id, media_id, at_ms, path)
			select $1, a.id, $2, $4, $5 from actors a join media_actors ma on ma.actor_id = a.id and ma.media_id = $2
			where a.name = $3
			on conflict (owner_id, actor_id) do update set media_id = excluded.media_id, at_ms = excluded.at_ms, path = excluded.path`,
			owner, id, actor, f.AtMs, f.Path)
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil || n == 0 {
			return errors.Join(err, fmt.Errorf("media %d has no actor %q: %w", id, actor, media.ErrNotFound))
		}
		return nil
	})
}

func (r *MediaRepo) Face(ctx context.Context, owner int64, actor string) (media.Face, error) {
	var (
		f  media.Face
		id int64
	)
	err := r.db.QueryRowContext(ctx, `select f.media_id, f.at_ms, f.path from actor_faces f
		join actors a on a.id = f.actor_id
		join media_actors ma on ma.actor_id = a.id and ma.media_id = f.media_id
		join media m on m.id = f.media_id and m.missing_since is null and m.binned_at is null
		where f.owner_id = $1 and m.owner_id = $1 and a.name = $2`, owner, actor).Scan(&id, &f.AtMs, &f.Path)
	if errors.Is(err, sql.ErrNoRows) {
		return f, fmt.Errorf("actor %q has no chosen frame: %w", actor, media.ErrNotFound)
	}
	f.MediaID = strconv.FormatInt(id, 10)
	return f, err
}

// clearActor deletes the owner's row about an actor from table, a name from this file.
func (r *MediaRepo) clearActor(ctx context.Context, table string, owner int64, actor string) error {
	var known bool
	if err := r.db.QueryRowContext(ctx, `select exists (select 1 from actors a
		join media_actors ma on ma.actor_id = a.id join media m on m.id = ma.media_id
		where a.name = $2 and m.owner_id = $1 and m.missing_since is null and m.binned_at is null)`, owner, actor).Scan(&known); err != nil {
		return err
	}
	if !known {
		return fmt.Errorf("actor %q: %w", actor, media.ErrNotFound)
	}
	_, err := r.db.ExecContext(ctx, `delete from `+table+` p using actors a
		where p.actor_id = a.id and p.owner_id = $1 and a.name = $2`, owner, actor)
	return err
}
