package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// MediaRepo implements media.Repository and media.Syncer.
type MediaRepo struct {
	db    *sql.DB
	types *pgtype.Map
}

func NewMediaRepo(db *sql.DB) *MediaRepo {
	return &MediaRepo{db: db, types: pgtype.NewMap()}
}

// likeEscape makes a user's search text literal inside a LIKE pattern: "50%" finds "50%".
func likeEscape(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// parseID turns the wire id back into the primary key. Anything that isn't one can't exist.
func parseID(id string) (int64, error) {
	n, err := strconv.ParseInt(id, 10, 64)
	if err != nil || n <= 0 {
		return 0, fmt.Errorf("media id %q: %w", id, media.ErrNotFound)
	}
	return n, nil
}

// The actors of a row as one JSON array, so a list is one query, not 1 + N.
// 'folder' sorts before 'manual', so the folder actor comes first.
const actorsJSON = `coalesce((
	select json_agg(json_build_object('name', a.name, 'source', ma.source) order by ma.source, a.name)
	from media_actors ma join actors a on a.id = ma.actor_id
	where ma.media_id = m.id), '[]')`

const tagsJSON = `coalesce((
	select json_agg(t.name order by lower(t.name))
	from media_tags mt join tags t on t.id = mt.tag_id
	where mt.media_id = m.id), '[]')`

// selectMedia selects the columns scanMedia reads, then any extra ones (scanned by its extra args).
func selectMedia(extra string) string {
	return `select m.id, m.owner_id, m.fingerprint, m.kind, m.title, m.rel_path, m.mime_type, m.size_bytes,
	m.mod_time, m.added_at, cm.page_count, ` + actorsJSON + `, ` + tagsJSON + `,
	m.favorited_at is not null, m.watch_later_at is not null, m.anime,
	vm.extracted_at is not null, vm.duration_ms, vm.width, vm.height, vm.codec, vm.fps, vm.thumbnail_path,
	case when vm.preview_source_mod_time = m.mod_time then vm.preview_path end,
	case when vm.storyboard_source_mod_time = m.mod_time then vm.storyboard_path end, vm.storyboard, m.binned_at,
	case when vm.shorts_source_mod_time = m.mod_time then (select count(*) from video_shorts s where s.media_id = m.id) else 0 end,
	coalesce(vm.extracted_at is null and vm.source_mod_time = m.mod_time and vm.attempts >= 3, false)` + extra + `
	from media m
	left join comic_metadata cm on cm.media_id = m.id
	left join video_metadata vm on vm.media_id = m.id`
}

type scanner interface{ Scan(dest ...any) error }

func scanMedia(row scanner, extra ...any) (media.Media, error) {
	var (
		m          media.Media
		id         int64
		pageCount  sql.NullInt64
		actors     []byte
		tags       []byte
		extracted  sql.NullBool
		durationMs sql.NullInt64
		width      sql.NullInt64
		height     sql.NullInt64
		codec      sql.NullString
		fps        sql.NullFloat64
		thumb      sql.NullString
		preview    sql.NullString
		sheet      sql.NullString
		sheetJSON  []byte
		binnedAt   sql.NullTime
		clips      int
		unreadable bool
	)
	dest := append([]any{&id, &m.OwnerID, &m.Fingerprint, &m.Kind, &m.Title, &m.RelPath, &m.MimeType, &m.SizeBytes,
		&m.ModTime, &m.AddedAt, &pageCount, &actors, &tags, &m.Favorite, &m.WatchLater, &m.Anime,
		&extracted, &durationMs, &width, &height, &codec, &fps, &thumb, &preview,
		&sheet, &sheetJSON, &binnedAt, &clips, &unreadable}, extra...)
	if err := row.Scan(dest...); err != nil {
		return m, err
	}
	m.ID = strconv.FormatInt(id, 10)
	m.ModTime, m.AddedAt = m.ModTime.UTC(), m.AddedAt.UTC()
	if pageCount.Valid {
		m.Comic = &media.ComicMeta{PageCount: int(pageCount.Int64)}
	}
	if err := json.Unmarshal(actors, &m.Actors); err != nil {
		return m, fmt.Errorf("decode actors: %w", err)
	}
	if len(m.Actors) == 0 {
		m.Actors = nil
	}
	if err := json.Unmarshal(tags, &m.Tags); err != nil {
		return m, fmt.Errorf("decode tags: %w", err)
	}
	if len(m.Tags) == 0 {
		m.Tags = nil
	}
	m.Unreadable = unreadable
	if binnedAt.Valid {
		t := binnedAt.Time.UTC()
		m.BinnedAt = &t
	}
	if extracted.Bool {
		m.Video = &media.VideoMeta{DurationMs: durationMs.Int64, Width: int(width.Int64), Height: int(height.Int64),
			Codec: codec.String, FPS: fps.Float64, HasThumbnail: thumb.String != "", ThumbPath: thumb.String,
			HasPreview: preview.String != "", PreviewPath: preview.String, ClipCount: clips}
		if sheet.String != "" {
			m.Video.StoryboardPath = sheet.String
			if err := json.Unmarshal(sheetJSON, &m.Video.Storyboard); err != nil {
				return m, fmt.Errorf("decode storyboard: %w", err)
			}
		}
	}
	return m, nil
}

// listWhere is the filter List and Count share; its arguments are $1 to $5.
func listWhere(owner int64, f media.ListFilter) (string, []any) {
	where := `where m.owner_id = $1 and m.missing_since is null and m.binned_at is null
		  and ($2::text = '' or m.kind = $2)
		  and ($3::text = '' or exists (
		      select 1 from media_actors ma join actors a on a.id = ma.actor_id
		      where ma.media_id = m.id and a.name = $3))
		  and ($4::text = '' or m.title ilike '%' || $4 || '%' escape '\' or exists (
		      select 1 from media_actors ma join actors a on a.id = ma.actor_id
		      where ma.media_id = m.id and a.name ilike '%' || $4 || '%' escape '\') or exists (
		      select 1 from media_tags mt join tags t on t.id = mt.tag_id
		      where mt.media_id = m.id and t.name ilike '%' || $4 || '%' escape '\'))
		  and ($5::text = '' or exists (
		      select 1 from media_tags mt join tags t on t.id = mt.tag_id
		      where mt.media_id = m.id and lower(t.name) = lower($5)))`
	kind := f.Kind
	switch f.Kind {
	case media.KindAnime:
		kind = media.KindVideo
		where += ` and m.anime`
	case media.AllVideo:
		kind = media.KindVideo
	case media.KindVideo:
		where += ` and not m.anime`
	}
	if col := savedColumn(f.List); col != "" {
		where += ` and ` + col + ` is not null`
	}
	return where, []any{owner, string(kind), f.Actor, likeEscape(f.Query), f.Tag}
}

// savedColumn says when an item was put on a list; "" for no list.
func savedColumn(l media.SavedList) string {
	switch l {
	case media.Favorites:
		return `m.favorited_at`
	case media.WatchLater:
		return `m.watch_later_at`
	}
	return ""
}

// playedAt is the owner's last watch or read of m; 'epoch' when there is none, so it can be compared.
const playedAt = `coalesce(
	(select w.updated_at from watch_progress w where w.media_id = m.id and w.user_id = m.owner_id),
	(select rp.updated_at from reading_progress rp where rp.media_id = m.id and rp.user_id = m.owner_id),
	'epoch'::timestamptz)`

func (r *MediaRepo) Count(ctx context.Context, owner int64, f media.ListFilter) (int, error) {
	where, args := listWhere(owner, f)
	var n int
	err := r.db.QueryRowContext(ctx, `select count(*) from media m `+where, args...).Scan(&n)
	return n, err
}

func (r *MediaRepo) List(ctx context.Context, owner int64, f media.ListFilter) ([]media.Media, error) {
	where, args := listWhere(owner, f)
	// Everything but the title runs newest, longest or latest first, with the id to break ties.
	extra, key := "", ""
	switch f.Sort {
	case media.SortRecent:
		key = `m.added_at`
	case media.SortDuration:
		key = `coalesce(vm.duration_ms, 0)`
	case media.SortPlayed:
		key = playedAt
		extra = ", " + playedAt
	case media.SortRandom:
		if f.After != nil {
			return nil, errors.New("a random list has no next page")
		}
		key = `random()`
	case media.SortSaved:
		if key = savedColumn(f.List); key == "" {
			return nil, errors.New("sorting by saved needs a list")
		}
		extra = ", " + key
	}
	// Title runs A to Z, the rest newest first; Reverse turns either around, id and all.
	asc := key == ""
	if key == "" {
		key = `m.sort_title`
	}
	if f.Reverse && f.Sort != media.SortRandom {
		asc = !asc
	}
	dir, after := ` desc`, `<`
	if asc {
		dir, after = ``, `>`
	}
	order := ` order by ` + key + dir + `, m.id` + dir
	if f.After != nil {
		id, err := strconv.ParseInt(f.After.ID, 10, 64)
		if err != nil {
			return nil, fmt.Errorf("cursor id %q: %w", f.After.ID, media.ErrNotFound)
		}
		// Row comparisons match the order by column for column, so the index serves the seek.
		var last any
		switch f.Sort {
		case media.SortRecent:
			last = f.After.AddedAt
		case media.SortDuration:
			last = f.After.DurationMs
		case media.SortPlayed:
			last = f.After.PlayedAt
		case media.SortSaved:
			last = f.After.SavedAt
		default:
			last = f.After.Title
		}
		args = append(args, last, id)
		where += ` and (` + key + `, m.id) ` + after + ` ($6, $7)`
	}
	limit := ""
	if f.Limit > 0 {
		args = append(args, f.Limit)
		limit = fmt.Sprintf(" limit $%d", len(args))
	}
	rows, err := r.db.QueryContext(ctx, selectMedia(extra)+"\n"+where+order+limit, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []media.Media{}
	for rows.Next() {
		var at time.Time // what the extra column holds
		var dest []any
		if extra != "" {
			dest = append(dest, &at)
		}
		m, err := scanMedia(rows, dest...)
		if err != nil {
			return nil, err
		}
		switch f.Sort {
		case media.SortPlayed:
			m.PlayedAt = at.UTC()
		case media.SortSaved:
			m.SavedAt = at.UTC()
		}
		out = append(out, m)
	}
	return out, rows.Err() // an error mid-stream would otherwise look like a short list
}

func (r *MediaRepo) Get(ctx context.Context, owner int64, id string) (media.Media, error) {
	n, err := parseID(id)
	if err != nil {
		return media.Media{}, err
	}
	var pages []string
	m, err := scanMedia(r.db.QueryRowContext(ctx, selectMedia(", cm.pages")+`
		where m.id = $1 and m.owner_id = $2 and m.missing_since is null and m.binned_at is null`, n, owner), r.types.SQLScanner(&pages))
	if errors.Is(err, sql.ErrNoRows) {
		return media.Media{}, fmt.Errorf("media %s: %w", id, media.ErrNotFound)
	}
	if err != nil {
		return media.Media{}, err
	}
	if m.Comic != nil {
		m.Comic.Pages = pages
	}
	return m, nil
}

// Sync is one owner's scan write in one transaction: either the database reflects this scan
// or the previous one, never half of each (and a crash mid-scan leaves nothing to clean up).
func (r *MediaRepo) Sync(ctx context.Context, owner int64, found []media.Media, seenAt time.Time) (media.SyncStats, error) {
	var st media.SyncStats
	seenAt = seenAt.UTC().Truncate(time.Microsecond) // Postgres precision; compared below
	err := inTx(ctx, r.db, func(tx *sql.Tx) error {
		upsert, err := tx.PrepareContext(ctx, `
			insert into media (owner_id, fingerprint, kind, title, rel_path, mime_type, size_bytes, mod_time, added_at, last_seen_at, anime, sort_title)
			values ($9, $1, $2, $3, $4, $5, $6, $7, $8, $8, $10, $11)
			on conflict (fingerprint) do update set
				owner_id = excluded.owner_id, kind = excluded.kind, title = excluded.title, rel_path = excluded.rel_path,
				mime_type = excluded.mime_type, size_bytes = excluded.size_bytes, mod_time = excluded.mod_time,
				last_seen_at = excluded.last_seen_at, anime = excluded.anime, sort_title = excluded.sort_title, missing_since = null
			returning id`)
		if err != nil {
			return err
		}
		defer upsert.Close()

		for _, m := range found {
			if m.Fingerprint == "" {
				return fmt.Errorf("sync %q: empty fingerprint", m.RelPath)
			}
			var id int64
			if err := upsert.QueryRowContext(ctx, m.Fingerprint, m.Kind, m.Title, m.RelPath, m.MimeType,
				m.SizeBytes, m.ModTime, seenAt, owner, m.Anime, m.SortTitle()).Scan(&id); err != nil {
				return fmt.Errorf("upsert %q: %w", m.RelPath, err)
			}
			switch m.Kind {
			case media.KindComic:
				st.Comics++
				if err := syncComic(ctx, tx, id, m.Comic); err != nil {
					return fmt.Errorf("comic %q: %w", m.RelPath, err)
				}
			case media.KindVideo:
				st.Videos++
				if err := syncFolderActor(ctx, tx, id, folderActor(m)); err != nil {
					return fmt.Errorf("actor %q: %w", m.RelPath, err)
				}
			}
		}

		res, err := tx.ExecContext(ctx, `update media set missing_since = $1
			where owner_id = $2 and last_seen_at < $1 and missing_since is null`, seenAt, owner)
		if err != nil {
			return err
		}
		n, err := res.RowsAffected()
		st.Missing = int(n)
		return err
	})
	return st, err
}

func folderActor(m media.Media) string {
	for _, a := range m.Actors {
		if a.Source == media.ActorFromFolder {
			return a.Name
		}
	}
	return ""
}

func syncComic(ctx context.Context, tx *sql.Tx, id int64, c *media.ComicMeta) error {
	if c == nil || c.PageCount == 0 {
		return errors.New("comic without pages")
	}
	// Rewrite the page list only when it changed: most rescans touch nothing here.
	_, err := tx.ExecContext(ctx, `
		insert into comic_metadata (media_id, page_count, pages) values ($1, $2, $3)
		on conflict (media_id) do update set page_count = excluded.page_count, pages = excluded.pages
		where comic_metadata.pages is distinct from excluded.pages`, id, c.PageCount, c.Pages)
	return err
}

func upsertActor(ctx context.Context, q execer, name string) (int64, error) {
	var id int64
	// "do update" (a no-op write) rather than "do nothing" so returning gives the existing id.
	err := q.QueryRowContext(ctx, `insert into actors (name) values ($1)
		on conflict (name) do update set name = excluded.name returning id`, name).Scan(&id)
	return id, err
}

// syncFolderActor makes the item's folder link match the scan. Manual links are untouched,
// except that a folder link to the same actor takes it over: the folder wins.
func syncFolderActor(ctx context.Context, tx *sql.Tx, mediaID int64, name string) error {
	var actorID sql.NullInt64
	if name != "" {
		id, err := upsertActor(ctx, tx, name)
		if err != nil {
			return err
		}
		actorID = sql.NullInt64{Int64: id, Valid: true}
	}
	if _, err := tx.ExecContext(ctx, `delete from media_actors
		where media_id = $1 and source = 'folder' and actor_id is distinct from $2`, mediaID, actorID); err != nil {
		return err
	}
	if !actorID.Valid {
		return nil
	}
	_, err := tx.ExecContext(ctx, `insert into media_actors (media_id, actor_id, source) values ($1, $2, 'folder')
		on conflict (media_id, actor_id) do update set source = 'folder' where media_actors.source <> 'folder'`,
		mediaID, actorID)
	return err
}

func (r *MediaRepo) ListActors(ctx context.Context, owner int64, anime bool) ([]media.ActorCount, error) {
	// The portrait rule is media.Portrait's: the chosen one, else fewest actors, then added first.
	rows, err := r.db.QueryContext(ctx, `
		select a.name, count(*), coalesce(sum(vm.duration_ms), 0), min(m.added_at),
			(array_agg(m.id order by ap.media_id is null, n.actors, m.added_at, m.id) filter (where vm.extracted_at is not null and vm.thumbnail_path <> ''))[1],
			(array_agg(m.mod_time order by ap.media_id is null, n.actors, m.added_at, m.id) filter (where vm.extracted_at is not null and vm.thumbnail_path <> ''))[1],
			coalesce(bool_or(m.id = ap.media_id) filter (where vm.extracted_at is not null and vm.thumbnail_path <> ''), false),
			max(af.media_id), max(af.at_ms),
			max(pp.picture_media_id) filter (where vm.extracted_at is not null and vm.thumbnail_path <> ''), max(m.mod_time) filter (where pp.actor_id is not null)
		from actors a
		join media_actors ma on ma.actor_id = a.id
		join media m on m.id = ma.media_id and m.missing_since is null and m.binned_at is null
		cross join lateral (select count(*) as actors from media_actors x where x.media_id = m.id) n
		left join video_metadata vm on vm.media_id = m.id
		left join actor_portraits ap on ap.owner_id = m.owner_id and ap.actor_id = a.id and ap.media_id = m.id
		left join actor_portraits pp on pp.owner_id = m.owner_id and pp.actor_id = a.id and pp.picture_media_id = m.id
		left join actor_faces af on af.owner_id = m.owner_id and af.actor_id = a.id and af.media_id = m.id
		where m.owner_id = $1 and m.anime = $2
		group by a.name
		order by a.name`, owner, anime)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []media.ActorCount{}
	for rows.Next() {
		var (
			c    media.ActorCount
			face sql.NullInt64
			mod  sql.NullTime
			from sql.NullInt64
			at   sql.NullInt64
			kept sql.NullInt64
			seen sql.NullTime
		)
		if err := rows.Scan(&c.Name, &c.VideoCount, &c.DurationMs, &c.AddedAt, &face, &mod, &c.PortraitChosen, &from, &at, &kept, &seen); err != nil {
			return nil, err
		}
		if face.Valid {
			c.Portrait = &media.Portrait{MediaID: strconv.FormatInt(face.Int64, 10), Version: media.Media{ModTime: mod.Time}.Version()}
		}
		// Only beside a choice that still counts: without one the picture is automatic again.
		if kept.Valid && c.PortraitChosen && kept.Int64 != face.Int64 {
			c.Picture = &media.Portrait{MediaID: strconv.FormatInt(kept.Int64, 10), Version: media.Media{ModTime: seen.Time}.Version()}
		}
		if from.Valid {
			c.FaceVersion = media.Face{MediaID: strconv.FormatInt(from.Int64, 10), AtMs: at.Int64}.Version()
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// lockVisible locks the owner's media row for the rest of the transaction and returns its kind.
func lockVisible(ctx context.Context, tx *sql.Tx, owner, id int64) (media.Kind, error) {
	var kind media.Kind
	err := tx.QueryRowContext(ctx, `select kind from media where id = $1 and owner_id = $2
		and missing_since is null and binned_at is null for update`,
		id, owner).Scan(&kind)
	if errors.Is(err, sql.ErrNoRows) {
		return "", fmt.Errorf("media %d: %w", id, media.ErrNotFound)
	}
	return kind, err
}

func (r *MediaRepo) AddActor(ctx context.Context, owner int64, mediaID, name string) (media.Media, error) {
	id, err := parseID(mediaID)
	if err != nil {
		return media.Media{}, err
	}
	err = inTx(ctx, r.db, func(tx *sql.Tx) error {
		kind, err := lockVisible(ctx, tx, owner, id)
		if err != nil {
			return err
		}
		if kind != media.KindVideo {
			return media.ErrNotVideo
		}
		actorID, err := upsertActor(ctx, tx, name)
		if err != nil {
			return err
		}
		// Already linked (folder or manual): nothing to do. Idempotent.
		_, err = tx.ExecContext(ctx, `insert into media_actors (media_id, actor_id, source) values ($1, $2, 'manual')
			on conflict (media_id, actor_id) do nothing`, id, actorID)
		return err
	})
	if err != nil {
		return media.Media{}, err
	}
	return r.Get(ctx, owner, mediaID)
}

func (r *MediaRepo) RemoveActor(ctx context.Context, owner int64, mediaID, name string) error {
	id, err := parseID(mediaID)
	if err != nil {
		return err
	}
	return inTx(ctx, r.db, func(tx *sql.Tx) error {
		if _, err := lockVisible(ctx, tx, owner, id); err != nil {
			return err
		}
		var (
			source  media.ActorSource
			actorID int64
		)
		err := tx.QueryRowContext(ctx, `select ma.source, ma.actor_id from media_actors ma
			join actors a on a.id = ma.actor_id where ma.media_id = $1 and a.name = $2`, id, name).Scan(&source, &actorID)
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("media %d has no actor %q: %w", id, name, media.ErrNotFound)
		}
		if err != nil {
			return err
		}
		if source == media.ActorFromFolder {
			return media.ErrFolderActor
		}
		_, err = tx.ExecContext(ctx, `delete from media_actors where media_id = $1 and actor_id = $2`, id, actorID)
		return err
	})
}
