package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/shorts"
)

// PendingShorts returns videos with current metadata whose clips are missing or stale.
func (r *MediaRepo) PendingShorts(ctx context.Context, limit, maxAttempts int) ([]media.PendingVideo, error) {
	return r.pendingDerived(ctx, `
		(vm.shorts_source_mod_time is distinct from m.mod_time
		 or (not exists (select 1 from video_shorts s where s.media_id = m.id) and vm.shorts_attempts < $2))`, limit, maxAttempts)
}

// SetShorts replaces a video's clips in one transaction: the feed sees the old set or the new.
func (r *MediaRepo) SetShorts(ctx context.Context, mediaID string, clips []shorts.Generated, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, `delete from video_shorts where media_id = $1`, id); err != nil {
			return err
		}
		for _, c := range clips {
			if _, err := tx.ExecContext(ctx, `insert into video_shorts (media_id, n, start_ms, duration_ms, path) values ($1, $2, $3, $4, $5)`,
				id, c.N, c.StartMs, c.DurationMs, c.Path); err != nil {
				return err
			}
		}
		_, err := tx.ExecContext(ctx, `update video_metadata set shorts_source_mod_time = $2, shorts_attempts = 0, shorts_error = null
			where media_id = $1`, id, sourceMod)
		return err
	})
}

func (r *MediaRepo) RecordShortsFailure(ctx context.Context, mediaID, msg string, sourceMod time.Time) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	if len(msg) > 2000 {
		msg = msg[:2000]
	}
	_, err = r.db.ExecContext(ctx, `update video_metadata set
		shorts_attempts = case when shorts_source_mod_time is not distinct from $3 then shorts_attempts + 1 else 1 end,
		shorts_error = $2, shorts_source_mod_time = $3 where media_id = $1`, id, msg, sourceMod)
	return err
}

// ShortClip returns one clip's file, for serving.
func (r *MediaRepo) ShortClip(ctx context.Context, owner int64, mediaID string, n int) (path string, version string, err error) {
	id, err := parseID(mediaID)
	if err != nil {
		return "", "", err
	}
	var mod time.Time
	err = r.db.QueryRowContext(ctx, `select s.path, m.mod_time from video_shorts s join media m on m.id = s.media_id
		join video_metadata vm on vm.media_id = m.id
		where s.media_id = $1 and s.n = $2 and m.owner_id = $3 and m.missing_since is null and m.binned_at is null
		  and vm.shorts_source_mod_time = m.mod_time`, id, n, owner).Scan(&path, &mod)
	if err == sql.ErrNoRows {
		return "", "", fmt.Errorf("short %s/%d: %w", mediaID, n, media.ErrNotFound)
	}
	return path, strconv.FormatInt(mod.UnixMilli(), 10), err
}

// ShortsFeed returns the next page of one owner's seeded feed: every visible comic and every video with
// current clips (or, of those, the ones of one kind), in md5(seed || id) order. The order is a pure function of the seed, so paging
// with a (key, id) cursor never repeats or skips, and a new seed is a new shuffle — no state on
// the server.
func (r *MediaRepo) ShortsFeed(ctx context.Context, owner int64, kind media.Kind, seed string, after *shorts.FeedCursor, limit int) ([]shorts.FeedItem, error) {
	args := []any{seed, limit, owner}
	cond := ""
	switch kind {
	case media.KindVideo:
		cond = ` and m.kind = 'video' and not m.anime`
	case media.AllVideo:
		cond = ` and m.kind = 'video'`
	case media.KindAnime:
		cond = ` and m.anime`
	case media.KindComic:
		cond = ` and m.kind = 'comic'`
	}
	if after != nil {
		id, err := strconv.ParseInt(after.ID, 10, 64)
		if err != nil {
			return nil, fmt.Errorf("cursor: %w", media.ErrNotFound)
		}
		args = append(args, after.Key, id)
		cond += ` and (md5($1 || m.id::text), m.id) > ($4, $5)`
	}
	rows, err := r.db.QueryContext(ctx, `
		select m.id, m.kind, m.title, m.mod_time, coalesce(cm.page_count, 0), md5($1 || m.id::text) as k,
			`+actorsJSON+`, m.favorited_at is not null, m.watch_later_at is not null, m.anime
		from media m
		left join comic_metadata cm on cm.media_id = m.id
		left join video_metadata vm on vm.media_id = m.id
		where m.owner_id = $3 and m.missing_since is null and m.binned_at is null
		  and (m.kind = 'comic'
		       or (vm.shorts_source_mod_time = m.mod_time and exists (select 1 from video_shorts s where s.media_id = m.id)))`+cond+`
		order by k, m.id
		limit $2`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var (
		items []shorts.FeedItem
		vids  []int64
		byID  = map[int64]int{}
	)
	for rows.Next() {
		var (
			it  shorts.FeedItem
			id  int64
			mod time.Time
			who []byte
		)
		if err := rows.Scan(&id, &it.Kind, &it.Title, &mod, &it.PageCount, &it.Key, &who, &it.Favorite, &it.WatchLater, &it.Anime); err != nil {
			return nil, err
		}
		var tags []media.ActorTag
		if err := json.Unmarshal(who, &tags); err != nil {
			return nil, fmt.Errorf("decode actors: %w", err)
		}
		for _, t := range tags {
			it.Actors = append(it.Actors, t.Name)
		}
		it.MediaID = strconv.FormatInt(id, 10)
		it.Version = strconv.FormatInt(mod.UnixMilli(), 10)
		if it.Kind == "video" {
			vids = append(vids, id)
			byID[id] = len(items)
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(vids) > 0 {
		crows, err := r.db.QueryContext(ctx, `select media_id, n, start_ms, duration_ms from video_shorts
			where media_id = any($1) order by media_id, n`, vids)
		if err != nil {
			return nil, err
		}
		defer crows.Close()
		for crows.Next() {
			var (
				id int64
				c  shorts.Clip
			)
			if err := crows.Scan(&id, &c.N, &c.StartMs, &c.DurationMs); err != nil {
				return nil, err
			}
			items[byID[id]].Clips = append(items[byID[id]].Clips, c)
		}
		if err := crows.Err(); err != nil {
			return nil, err
		}
	}
	return items, nil
}

// ActorClips returns up to perActor random films of each of the owner's actors (for anime: series), as the clip from the
// middle of each film, grouped by actor name. Films without current clips are left out.
func (r *MediaRepo) ActorClips(ctx context.Context, owner int64, anime bool, perActor int) ([]shorts.ActorClip, error) {
	rows, err := r.db.QueryContext(ctx, `
		select name, id, mod_time, n from (
			select a.name, m.id, m.mod_time, mid.n, row_number() over (partition by a.id order by random()) as pick
			from actors a
			join media_actors ma on ma.actor_id = a.id
			join media m on m.id = ma.media_id and m.missing_since is null and m.binned_at is null
			join video_metadata vm on vm.media_id = m.id and vm.shorts_source_mod_time = m.mod_time
			cross join lateral (
				select (array_agg(s.n order by s.n))[count(*) / 2 + 1] as n from video_shorts s where s.media_id = m.id
			) mid
			where m.owner_id = $1 and m.anime = $3 and mid.n is not null
		) picked
		where pick <= $2
		order by name, pick`, owner, perActor, anime)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []shorts.ActorClip
	for rows.Next() {
		var (
			c   shorts.ActorClip
			id  int64
			mod time.Time
		)
		if err := rows.Scan(&c.Name, &id, &mod, &c.N); err != nil {
			return nil, err
		}
		c.MediaID = strconv.FormatInt(id, 10)
		c.Version = strconv.FormatInt(mod.UnixMilli(), 10)
		out = append(out, c)
	}
	return out, rows.Err()
}

// ReferencedCachePaths lists every thumbnail, preview, storyboard and clip still in use: those of
// visible or binned items and of items missing for less than the grace period (a drive may come back).
func (r *MediaRepo) ReferencedCachePaths(ctx context.Context, missingBefore time.Time) (map[string]bool, error) {
	rows, err := r.db.QueryContext(ctx, `
		with kept as (select id from media where missing_since is null or missing_since > $1)
		select vm.thumbnail_path from video_metadata vm join kept on kept.id = vm.media_id where vm.thumbnail_path is not null
		union all
		select vm.preview_path from video_metadata vm join kept on kept.id = vm.media_id where vm.preview_path is not null
		union all
		select vm.storyboard_path from video_metadata vm join kept on kept.id = vm.media_id where vm.storyboard_path is not null
		union all
		select s.path from video_shorts s join kept on kept.id = s.media_id
		union all
		select f.path from actor_faces f join kept on kept.id = f.media_id`, missingBefore)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var p string
		if err := rows.Scan(&p); err != nil {
			return nil, err
		}
		out[p] = true
	}
	return out, rows.Err()
}
