package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"testing"
	"testing/fstest"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/media/repotest"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
	"github.com/ShouryaTyagi042/Velora/server/internal/shorts"
	"github.com/ShouryaTyagi042/Velora/server/migrations"
)

// testDB is a migrated database, or nil when VELORA_TEST_DSN is unset (tests skip).
var testDB *sql.DB

func TestMain(m *testing.M) {
	dsn := os.Getenv("VELORA_TEST_DSN")
	if dsn == "" {
		os.Exit(m.Run())
	}
	ctx := context.Background()
	db, err := Open(ctx, dsn)
	if err != nil {
		fmt.Fprintln(os.Stderr, "open test db:", err)
		os.Exit(1)
	}
	// Start from nothing so migrations themselves are tested every run.
	if _, err := db.ExecContext(ctx, `drop schema public cascade; create schema public`); err != nil {
		fmt.Fprintln(os.Stderr, "reset test db:", err)
		os.Exit(1)
	}
	if _, err := Migrate(ctx, db, migrations.FS); err != nil {
		fmt.Fprintln(os.Stderr, "migrate test db:", err)
		os.Exit(1)
	}
	testDB = db
	code := m.Run()
	db.Close()
	os.Exit(code)
}

// fresh empties every table (keeping the schema) and returns the db, with two accounts:
// 'one' (id 1, which owns the media the tests sync) and 'two' (id 2).
func fresh(t *testing.T) *sql.DB {
	t.Helper()
	if testDB == nil {
		t.Skip("VELORA_TEST_DSN not set")
	}
	if _, err := testDB.Exec(truncateAll); err != nil {
		t.Fatal(err)
	}
	if _, err := testDB.Exec(`insert into users (username, password_hash) values ('one', 'x'), ('two', 'x')`); err != nil {
		t.Fatal(err)
	}
	return testDB
}

func TestMediaRepoContract(t *testing.T) {
	repotest.Run(t, func(t *testing.T) repotest.Store { return NewMediaRepo(fresh(t)) })
}

func TestMigrateIsIdempotent(t *testing.T) {
	db := fresh(t)
	v1, err := Migrate(context.Background(), db, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	v2, err := Migrate(context.Background(), db, migrations.FS)
	if err != nil || v1 != v2 || v1 == 0 {
		t.Fatalf("re-run: %d, %d, %v", v1, v2, err)
	}
}

// Dots in a name are ordinary; only a ".." path segment climbs out of the library (0013).
func TestRelPathDots(t *testing.T) {
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	for relPath, ok := range map[string]bool{
		"one/movies/A/Wait... What.mp4": true,
		"one/movies/A../..b.mp4":        true,
		"../movies/a.mp4":               false,
		"one/../two/movies/a.mp4":       false,
		"one/movies/..":                 false,
		"..":                            false,
		"/one/movies/a.mp4":             false,
	} {
		r := NewMediaRepo(fresh(t))
		v := media.Media{Fingerprint: "f", Kind: media.KindVideo, Title: "V", RelPath: relPath, MimeType: "video/mp4", SizeBytes: 1, ModTime: mod}
		if _, err := r.Sync(context.Background(), 1, []media.Media{v}, mod); (err == nil) != ok {
			t.Errorf("%q: err = %v, want accepted = %v", relPath, err, ok)
		}
	}
}

func TestVideoMetadataLifecycle(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	r := NewMediaRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	v := media.Media{Fingerprint: "f", Kind: media.KindVideo, Title: "V", RelPath: "movies/v.mp4", MimeType: "video/mp4", SizeBytes: 1, ModTime: mod}
	if _, err := r.Sync(ctx, 1, []media.Media{v}, mod); err != nil {
		t.Fatal(err)
	}
	pending, err := r.PendingVideos(ctx, 10, 3)
	if err != nil || len(pending) != 1 {
		t.Fatalf("pending = %v, %v", pending, err)
	}
	id := pending[0].ID

	for i := 0; i < 3; i++ {
		if err := r.RecordVideoFailure(ctx, id, "bad", mod); err != nil {
			t.Fatal(err)
		}
	}
	if p, _ := r.PendingVideos(ctx, 10, 3); len(p) != 0 {
		t.Fatalf("still pending after max attempts: %v", p)
	}

	// The file changes: attempts start over.
	mod2 := mod.Add(time.Hour)
	v.ModTime = mod2
	r.Sync(ctx, 1, []media.Media{v}, mod2)
	if p, _ := r.PendingVideos(ctx, 10, 3); len(p) != 1 {
		t.Fatalf("changed file not pending: %v", p)
	}
	meta := media.VideoMeta{DurationMs: 4000, Width: 320, Height: 240, Codec: "h264", FPS: 25, ThumbPath: "thumbs/f.jpg"}
	if err := r.SetVideoMetadata(ctx, id, meta, mod2); err != nil {
		t.Fatal(err)
	}
	if p, _ := r.PendingVideos(ctx, 10, 3); len(p) != 0 {
		t.Fatalf("pending after success: %v", p)
	}
	got, err := r.Get(ctx, 1, id)
	if err != nil || got.Video == nil || got.Video.DurationMs != 4000 || !got.Video.HasThumbnail || got.Video.ThumbPath != "thumbs/f.jpg" {
		t.Fatalf("Get video meta = %+v, %v", got.Video, err)
	}
}

func TestProgressGuardAndContinue(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	mr, pr := NewMediaRepo(db), NewProgressRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	mr.Sync(ctx, 1, []media.Media{
		{Fingerprint: "v", Kind: media.KindVideo, Title: "V", RelPath: "movies/v.mp4", SizeBytes: 1, ModTime: mod},
		{Fingerprint: "c", Kind: media.KindComic, Title: "C", RelPath: "comics/c", SizeBytes: 1, ModTime: mod,
			Comic: &media.ComicMeta{PageCount: 3, Pages: []string{"1", "2", "3"}}},
	}, mod)
	items, _ := mr.List(ctx, 1, media.ListFilter{})
	ids := map[string]string{}
	for _, m := range items {
		ids[m.Title] = m.ID
	}
	t1, t0 := mod.Add(2*time.Hour), mod.Add(time.Hour)

	p, err := pr.PutVideo(ctx, 1, ids["V"], 60_000, 6_000_000, t1)
	if err != nil || p.PositionMs != 60_000 || p.Completed {
		t.Fatalf("put = %+v, %v", p, err)
	}
	if p, _ := pr.PutVideo(ctx, 1, ids["V"], 1, 6_000_000, t0); p.PositionMs != 60_000 {
		t.Fatalf("stale write applied: %+v", p)
	}
	if _, err := pr.PutComic(ctx, 1, ids["C"], 2, 3, t1); err != nil {
		t.Fatal(err)
	}
	if _, err := pr.PutVideo(ctx, 1, "999999", 1, 10, t1); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("unknown media err = %v", err)
	}
	w, _ := pr.Continue(ctx, 1, media.KindVideo, 10)
	rd, _ := pr.Continue(ctx, 1, media.KindComic, 10)
	if len(w) != 1 || len(rd) != 1 || rd[0].Page != 2 {
		t.Fatalf("continue = %+v / %+v", w, rd)
	}
	pr.PutComic(ctx, 1, ids["C"], 3, 3, t1.Add(time.Minute))
	if rd, _ := pr.Continue(ctx, 1, media.KindComic, 10); len(rd) != 0 {
		t.Fatalf("finished comic still continuing: %+v", rd)
	}
	got, _ := pr.ForMedia(ctx, 1, []string{ids["V"], ids["C"], "x"})
	if len(got) != 2 || !got[ids["C"]].Completed {
		t.Fatalf("ForMedia = %+v", got)
	}
	if _, err := pr.Get(ctx, 2, ids["V"]); !errors.Is(err, progress.ErrNotFound) {
		t.Fatalf("other user sees progress: %v", err)
	}
}

func TestAuthRepo(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	svc := &auth.Service{Store: NewAuthRepo(db), Now: func() time.Time { return now }, Cost: 4}
	if _, err := svc.CreateUser(ctx, "Me", "long enough"); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.CreateUser(ctx, "me", "long enough"); !errors.Is(err, auth.ErrUserExists) {
		t.Fatalf("case-insensitive duplicate: %v", err)
	}
	tok, u, _, err := svc.Login(ctx, "ME", "long enough")
	if err != nil || u.Username != "Me" {
		t.Fatalf("login = %+v, %v", u, err)
	}
	if got, err := svc.Authenticate(ctx, tok); err != nil || got.ID != u.ID {
		t.Fatalf("authenticate = %+v, %v", got, err)
	}
	var stored string
	db.QueryRow(`select token_hash from sessions`).Scan(&stored)
	if stored == tok || stored != auth.HashToken(tok) {
		t.Fatal("token stored in the clear")
	}
	if err := svc.SetPassword(ctx, "me", "a new password"); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Authenticate(ctx, tok); !errors.Is(err, auth.ErrNoSession) {
		t.Fatalf("session survived a password change: %v", err)
	}
	// Progress rows now need a real user.
	mr, pr := NewMediaRepo(db), NewProgressRepo(db)
	mr.Sync(ctx, 1, []media.Media{{Fingerprint: "v", Kind: media.KindVideo, Title: "V", RelPath: "movies/v.mp4", SizeBytes: 1, ModTime: now}}, now)
	items, _ := mr.List(ctx, 1, media.ListFilter{})
	if _, err := pr.PutVideo(ctx, u.ID, items[0].ID, 1, 100, now); err != nil {
		t.Fatalf("progress for real user: %v", err)
	}
	if _, err := pr.PutVideo(ctx, 9999, items[0].ID, 1, 100, now); err == nil {
		t.Fatal("progress for a nonexistent user accepted")
	}
}

func TestPreviewLifecycle(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	r := NewMediaRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	r.Sync(ctx, 1, []media.Media{{Fingerprint: "f", Kind: media.KindVideo, Title: "V", RelPath: "movies/v.mp4", SizeBytes: 1, ModTime: mod}}, mod)
	if p, _ := r.PendingPreviews(ctx, 10, 3); len(p) != 0 {
		t.Fatalf("preview pending before metadata: %v", p)
	}
	id := mustList(t, r)[0].ID
	r.SetVideoMetadata(ctx, id, media.VideoMeta{DurationMs: 60_000, ThumbPath: "thumbs/f.jpg"}, mod)
	p, _ := r.PendingPreviews(ctx, 10, 3)
	if len(p) != 1 || p[0].DurationMs != 60_000 {
		t.Fatalf("pending = %+v", p)
	}
	for range 3 {
		r.RecordPreviewFailure(ctx, id, "boom", mod)
	}
	if p, _ := r.PendingPreviews(ctx, 10, 3); len(p) != 0 {
		t.Fatalf("retried past max: %v", p)
	}
	r.SetPreview(ctx, id, "previews/f.mp4", mod)
	got, _ := r.Get(ctx, 1, id)
	if got.Video == nil || !got.Video.HasPreview || got.Video.PreviewPath != "previews/f.mp4" {
		t.Fatalf("video = %+v", got.Video)
	}
	// The file changes: the old preview is hidden until regenerated, and it is pending again.
	mod2 := mod.Add(time.Hour)
	r.Sync(ctx, 1, []media.Media{{Fingerprint: "f", Kind: media.KindVideo, Title: "V", RelPath: "movies/v.mp4", SizeBytes: 1, ModTime: mod2}}, mod2)
	r.SetVideoMetadata(ctx, id, media.VideoMeta{DurationMs: 60_000}, mod2)
	if got, _ := r.Get(ctx, 1, id); got.Video.HasPreview {
		t.Fatal("stale preview still advertised")
	}
	if p, _ := r.PendingPreviews(ctx, 10, 3); len(p) != 1 {
		t.Fatalf("changed file not pending: %v", p)
	}
}

func mustList(t *testing.T, r *MediaRepo) []media.Media {
	t.Helper()
	items, err := r.List(context.Background(), 1, media.ListFilter{})
	if err != nil {
		t.Fatal(err)
	}
	return items
}

func TestShortsFeedPaging(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	r := NewMediaRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	var found []media.Media
	for i := range 12 {
		found = append(found, media.Media{Fingerprint: fmt.Sprintf("v%d", i), Kind: media.KindVideo, Title: fmt.Sprintf("V%d", i),
			RelPath: fmt.Sprintf("movies/v%d.mp4", i), SizeBytes: 1, ModTime: mod})
	}
	for i := range 5 {
		found = append(found, media.Media{Fingerprint: fmt.Sprintf("c%d", i), Kind: media.KindComic, Title: fmt.Sprintf("C%d", i),
			RelPath: fmt.Sprintf("comics/c%d", i), SizeBytes: 1, ModTime: mod, Comic: &media.ComicMeta{PageCount: 10, Pages: make([]string, 10)}})
	}
	r.Sync(ctx, 1, found, mod)
	items := mustList(t, r)
	withClips, clipped := 0, ""
	for _, m := range items {
		if m.Kind != media.KindVideo {
			continue
		}
		r.SetVideoMetadata(ctx, m.ID, media.VideoMeta{DurationMs: 600_000}, mod)
		if withClips < 9 { // three videos have no clips yet: not in the feed
			r.SetShorts(ctx, m.ID, []shorts.Generated{{Clip: shorts.Clip{N: 0, StartMs: 1000, DurationMs: 30_000}, Path: "x"},
				{Clip: shorts.Clip{N: 1, StartMs: 9000, DurationMs: 30_000}, Path: "y"}}, mod)
			withClips++
			clipped = m.ID
		}
	}
	counted := 0
	for _, m := range mustList(t, r) {
		if m.Video != nil && m.Video.ClipCount == 2 {
			counted++
		} else if m.Video != nil && m.Video.ClipCount != 0 {
			t.Errorf("clipCount = %d, want 2 or 0", m.Video.ClipCount)
		}
	}
	if counted != withClips {
		t.Errorf("%d videos count their clips, want %d", counted, withClips)
	}
	page := func(seed string, limit int) []string {
		var ids []string
		var after *shorts.FeedCursor
		for range 20 {
			got, err := r.ShortsFeed(ctx, 1, "", seed, after, limit)
			if err != nil {
				t.Fatal(err)
			}
			for _, it := range got {
				ids = append(ids, it.MediaID)
				if it.Kind == "video" && len(it.Clips) != 2 {
					t.Fatalf("clips = %+v", it.Clips)
				}
			}
			if len(got) < limit {
				break
			}
			after = &shorts.FeedCursor{Key: got[len(got)-1].Key, ID: got[len(got)-1].MediaID}
		}
		return ids
	}
	a := page("seed-a", 4)
	if len(a) != 14 { // 9 videos with clips + 5 comics
		t.Fatalf("feed has %d items", len(a))
	}
	seen := map[string]bool{}
	for _, id := range a {
		if seen[id] {
			t.Fatalf("duplicate %s", id)
		}
		seen[id] = true
	}
	if b := page("seed-a", 5); fmt.Sprint(b) != fmt.Sprint(a) {
		t.Fatal("same seed, different page size: different order")
	}
	if c := page("seed-b", 4); fmt.Sprint(c) == fmt.Sprint(a) {
		t.Fatal("a new seed should reshuffle")
	}
	if p, _, err := r.ShortClip(ctx, 1, clipped, 1); err != nil || p != "y" {
		t.Fatalf("ShortClip = %q, %v", p, err)
	}
	if _, _, err := r.ShortClip(ctx, 1, clipped, 7); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("missing clip err = %v", err)
	}
}

func TestActorClips(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	r := NewMediaRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	var found []media.Media
	for i := range 5 {
		found = append(found, media.Media{Fingerprint: fmt.Sprintf("v%d", i), Kind: media.KindVideo, Title: fmt.Sprintf("V%d", i),
			RelPath: fmt.Sprintf("movies/a/v%d.mp4", i), SizeBytes: 1, ModTime: mod, Actors: []media.ActorTag{{Name: "A", Source: media.ActorFromFolder}}})
	}
	r.Sync(ctx, 1, found, mod)
	ids := map[string]string{}
	for _, m := range mustList(t, r) {
		ids[m.Title] = m.ID
		r.SetVideoMetadata(ctx, m.ID, media.VideoMeta{DurationMs: 600_000}, mod)
	}
	set := func(title string, clips int) {
		var g []shorts.Generated
		for n := range clips {
			g = append(g, shorts.Generated{Clip: shorts.Clip{N: n, StartMs: int64(n) * 1000, DurationMs: 1000}, Path: fmt.Sprintf("%s-%d", title, n)})
		}
		if err := r.SetShorts(ctx, ids[title], g, mod); err != nil {
			t.Fatal(err)
		}
	}
	set("V0", 3)
	set("V1", 1)
	set("V2", 3)
	set("V3", 3) // binned below; V4 has no clips yet
	if _, err := db.ExecContext(ctx, `update media set binned_at = now() where id = $1`, ids["V3"]); err != nil {
		t.Fatal(err)
	}
	clips := func(owner int64, per int) map[string]int {
		got, err := r.ActorClips(ctx, owner, false, per)
		if err != nil {
			t.Fatal(err)
		}
		out := map[string]int{}
		for _, c := range got {
			if c.Name != "A" || c.Version == "" {
				t.Fatalf("clip = %+v", c)
			}
			out[c.MediaID] = c.N
		}
		return out
	}
	want := map[string]int{ids["V0"]: 1, ids["V1"]: 0, ids["V2"]: 1} // the middle clip of each
	if got := clips(1, 6); fmt.Sprint(got) != fmt.Sprint(want) {
		t.Fatalf("clips = %v, want %v", got, want)
	}
	if got := clips(1, 2); len(got) != 2 {
		t.Fatalf("at most two asked for: %v", got)
	}
	if got := clips(2, 6); len(got) != 0 {
		t.Fatalf("someone else's films: %v", got)
	}
}

// Drill 9: a migration that fails must leave the database at the previous version, untouched.
func TestFailedMigrationRollsBack(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	before, err := Migrate(ctx, db, migrations.FS)
	if err != nil {
		t.Fatal(err)
	}
	bad := fstest.MapFS{}
	entries, _ := fs.ReadDir(migrations.FS, ".")
	for _, e := range entries {
		b, _ := fs.ReadFile(migrations.FS, e.Name())
		bad[e.Name()] = &fstest.MapFile{Data: b}
	}
	bad["9998_half.sql"] = &fstest.MapFile{Data: []byte("create table half_done (id int); select 1/0;")}
	got, err := Migrate(ctx, db, bad)
	if err == nil || got != before {
		t.Fatalf("bad migration: version %d, err %v", got, err)
	}
	var exists bool
	db.QueryRow(`select exists (select 1 from information_schema.tables where table_name = 'half_done')`).Scan(&exists)
	if exists {
		t.Fatal("a failed migration left a table behind")
	}
}

func TestStoryboardLifecycleAndPurge(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	r := NewMediaRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	v := media.Media{Fingerprint: "f", Kind: media.KindVideo, Title: "V", RelPath: "one/movies/v.mp4", SizeBytes: 1, ModTime: mod}
	r.Sync(ctx, 1, []media.Media{v}, mod)
	id := mustList(t, r)[0].ID
	r.SetVideoMetadata(ctx, id, media.VideoMeta{DurationMs: 60_000, ThumbPath: "thumbs/f.jpg"}, mod)
	for range 3 {
		if p, _ := r.PendingStoryboards(ctx, 10, 3); len(p) != 1 {
			t.Fatalf("pending = %+v", p)
		}
		if err := r.RecordStoryboardFailure(ctx, id, "boom", mod); err != nil {
			t.Fatal(err)
		}
	}
	if p, _ := r.PendingStoryboards(ctx, 10, 3); len(p) != 0 {
		t.Fatalf("retried past max: %v", p)
	}
	sheet := media.Storyboard{IntervalMs: 1000, Count: 60, Columns: 10, Rows: 6, TileWidth: 320, TileHeight: 180}
	if err := r.SetStoryboard(ctx, id, "storyboards/f.jpg", sheet, mod); err != nil {
		t.Fatal(err)
	}
	got, _ := r.Get(ctx, 1, id)
	if got.Video.Storyboard == nil || *got.Video.Storyboard != sheet || got.Video.StoryboardPath != "storyboards/f.jpg" {
		t.Fatalf("video = %+v", got.Video)
	}
	r.SetShorts(ctx, id, []shorts.Generated{{Clip: shorts.Clip{N: 0, StartMs: 1, DurationMs: 30_000}, Path: "shorts/f/0.mp4"}}, mod)
	NewProgressRepo(db).PutVideo(ctx, 1, id, 5_000, 60_000, mod)
	r.AddActor(ctx, 1, id, "M")

	r.MoveToBin(ctx, 1, id)
	if refs, _ := r.ReferencedCachePaths(ctx, mod); len(refs) != 3 || !refs["storyboards/f.jpg"] {
		t.Fatalf("binned item's files up for cleanup: %v", refs)
	}
	if feed, _ := r.ShortsFeed(ctx, 1, "", "s", nil, 10); len(feed) != 0 {
		t.Fatalf("binned video in Shorts: %+v", feed)
	}
	if _, _, err := r.ShortClip(ctx, 1, id, 0); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("binned clip served: %v", err)
	}
	if w, _ := NewProgressRepo(db).Continue(ctx, 1, media.KindVideo, 10); len(w) != 0 {
		t.Fatalf("binned video in Continue: %+v", w)
	}
	cached, err := r.Purge(ctx, 1, id, func(string) error { return nil })
	if err != nil || len(cached) != 3 {
		t.Fatalf("purge = %v, %v", cached, err)
	}
	var n int
	db.QueryRow(`select (select count(*) from media) + (select count(*) from video_metadata) + (select count(*) from video_shorts)
		+ (select count(*) from watch_progress) + (select count(*) from media_actors)`).Scan(&n)
	if n != 0 {
		t.Fatalf("%d rows left behind", n)
	}
}

// What the contract tests can't reach: portraits, and the sorts over lengths and progress.
func TestPortraitsAndSorts(t *testing.T) {
	db := fresh(t)
	ctx := context.Background()
	r := NewMediaRepo(db)
	mod := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	film := func(title string) media.Media {
		return media.Media{Fingerprint: title, Kind: media.KindVideo, Title: title, RelPath: "one/movies/A/" + title + ".mp4",
			SizeBytes: 1, ModTime: mod, Actors: []media.ActorTag{{Name: "A", Source: media.ActorFromFolder}}}
	}
	// Added one after the other, so "added first" is known.
	r.Sync(ctx, 1, []media.Media{film("shared")}, mod)
	r.Sync(ctx, 1, []media.Media{film("shared"), film("solo")}, mod.Add(time.Hour))
	r.Sync(ctx, 1, []media.Media{film("shared"), film("solo"), film("newer")}, mod.Add(2*time.Hour))
	ids := map[string]string{}
	for _, m := range mustList(t, r) {
		ids[m.Title] = m.ID
	}
	r.AddActor(ctx, 1, ids["shared"], "B")

	if a, err := r.ListActors(ctx, 1, false); err != nil || a[0].Portrait != nil || a[0].DurationMs != 0 {
		t.Fatalf("portrait before any thumbnail: %+v, %v", a, err)
	}
	for title, ms := range map[string]int64{"shared": 3000, "solo": 1000, "newer": 2000} {
		if err := r.SetVideoMetadata(ctx, ids[title], media.VideoMeta{DurationMs: ms, ThumbPath: "thumbs/" + title}, mod); err != nil {
			t.Fatal(err)
		}
	}
	actors, err := r.ListActors(ctx, 1, false)
	if err != nil || len(actors) != 2 {
		t.Fatalf("actors = %+v, %v", actors, err)
	}
	version := media.Media{ModTime: mod}.Version()
	if a := actors[0]; a.VideoCount != 3 || a.DurationMs != 6000 || a.Portrait == nil || *a.Portrait != (media.Portrait{MediaID: ids["solo"], Version: version}) {
		t.Errorf("A should be shown by the oldest video they are alone in: %+v %+v", a, a.Portrait)
	}
	if b := actors[1]; b.VideoCount != 1 || b.Portrait == nil || b.Portrait.MediaID != ids["shared"] {
		t.Errorf("B = %+v", b)
	}
	if a := actors[0]; !a.AddedAt.Equal(mod) {
		t.Errorf("A was added with their first video, at %v; got %v", mod, a.AddedAt)
	}

	// The owner's choice beats the rule until it is taken back or leaves the library.
	face := func() string {
		t.Helper()
		l, err := r.ListActors(ctx, 1, false)
		if err != nil {
			t.Fatal(err)
		}
		if l[0].VideoCount < 2 || l[0].PortraitChosen != (l[0].Portrait.MediaID != ids["solo"]) {
			t.Fatalf("A = %+v", l[0])
		}
		return l[0].Portrait.MediaID
	}
	if err := r.SetPortrait(ctx, 1, "A", ids["newer"], false); err != nil || face() != ids["newer"] {
		t.Errorf("chosen portrait: %v", err)
	}
	r.MoveToBin(ctx, 1, ids["newer"])
	if face() != ids["solo"] {
		t.Error("a binned video still stands for A")
	}
	r.Restore(ctx, 1, ids["newer"])
	cover := func() (string, bool) {
		l, err := r.ListTags(ctx, 1)
		if err != nil || len(l) != 1 || l[0].Count != 2 || l[0].Cover == nil {
			t.Fatalf("tags = %+v, %v", l, err)
		}
		return l[0].Cover.MediaID, l[0].CoverChosen
	}
	for _, m := range []string{"solo", "newer"} {
		if _, err := r.AddTag(ctx, 1, ids[m], "Comedy"); err != nil {
			t.Fatal(err)
		}
	}
	auto, chosenCover := cover()
	other := ids["solo"]
	if auto == other {
		other = ids["newer"]
	}
	if chosenCover {
		t.Error("cover chosen by nobody")
	}
	if err := r.SetTagCover(ctx, 1, "comedy", other); err != nil {
		t.Fatal(err)
	}
	if got, ok := cover(); got != other || !ok {
		t.Errorf("chosen cover = %s, %v", got, ok)
	}
	if err := r.SetTagCover(ctx, 1, "Comedy", ids["shared"]); !errors.Is(err, media.ErrNotFound) {
		t.Errorf("cover without the tag: %v", err)
	}
	if err := r.SetTagCover(ctx, 1, "Comedy", ""); err != nil {
		t.Fatal(err)
	}
	if got, ok := cover(); got != auto || ok {
		t.Errorf("cleared cover = %s, %v", got, ok)
	}
	chosen := media.Face{MediaID: ids["newer"], AtMs: 1234, Path: "faces/x.jpg"}
	if _, err := r.Face(ctx, 1, "A"); !errors.Is(err, media.ErrNotFound) {
		t.Errorf("face before one is chosen: %v", err)
	}
	if err := r.SetFace(ctx, 1, "A", chosen); err != nil {
		t.Fatal(err)
	}
	if f, err := r.Face(ctx, 1, "A"); err != nil || f != chosen {
		t.Errorf("face = %+v, %v", f, err)
	}
	if l, _ := r.ListActors(ctx, 1, false); l[0].FaceVersion != chosen.Version() || l[1].FaceVersion != "" || l[0].VideoCount != 3 {
		t.Errorf("face versions: %+v", l)
	}
	if refs, _ := r.ReferencedCachePaths(ctx, time.Now()); !refs["faces/x.jpg"] {
		t.Error("cleanup would delete the face")
	}
	if err := r.SetFace(ctx, 1, "Nobody", chosen); !errors.Is(err, media.ErrNotFound) {
		t.Errorf("face of nobody: %v", err)
	}
	if err := r.MoveToBin(ctx, 1, ids["newer"]); err != nil {
		t.Fatal(err)
	}
	if _, err := r.Face(ctx, 1, "A"); !errors.Is(err, media.ErrNotFound) {
		t.Errorf("face from a binned video: %v", err)
	}
	if err := r.Restore(ctx, 1, ids["newer"]); err != nil {
		t.Fatal(err)
	}
	if err := r.ClearFace(ctx, 1, "A"); err != nil {
		t.Fatal(err)
	}
	if l, _ := r.ListActors(ctx, 1, false); l[0].FaceVersion != "" {
		t.Errorf("cleared, but %+v", l[0])
	}
	if err := r.SetPortrait(ctx, 1, "A", "", false); err != nil || face() != ids["solo"] {
		t.Errorf("back to automatic: %v", err)
	}
	// Chosen only to play: the picture stays what it was, through a second choice too.
	kept := func(plays, picture string) {
		t.Helper()
		l, err := r.ListActors(ctx, 1, false)
		if err != nil {
			t.Fatal(err)
		}
		got := l[0].Portrait.MediaID
		if l[0].Picture != nil {
			got = l[0].Picture.MediaID
		}
		if l[0].Portrait.MediaID != ids[plays] || got != ids[picture] {
			t.Errorf("A plays %s with the picture of %s; want %s and %s", l[0].Portrait.MediaID, got, ids[plays], ids[picture])
		}
	}
	for _, step := range []struct {
		id, plays, picture string
		keep               bool
	}{
		{"newer", "newer", "solo", true},
		{"shared", "shared", "solo", true},
		{"newer", "newer", "newer", false},
		{"shared", "shared", "newer", true},
	} {
		if err := r.SetPortrait(ctx, 1, "A", ids[step.id], step.keep); err != nil {
			t.Fatal(err)
		}
		kept(step.plays, step.picture)
	}
	if err := r.SetPortrait(ctx, 1, "A", "", false); err != nil {
		t.Fatal(err)
	}
	kept("solo", "solo")
	for _, c := range [][2]string{{"B", ids["solo"]}, {"Nobody", ""}, {"A", "999"}} {
		if err := r.SetPortrait(ctx, 1, c[0], c[1], false); !errors.Is(err, media.ErrNotFound) {
			t.Errorf("SetPortrait(%v) = %v", c, err)
		}
	}

	NewProgressRepo(db).PutVideo(ctx, 1, ids["solo"], 100, 1000, mod.Add(time.Minute))
	NewProgressRepo(db).PutVideo(ctx, 1, ids["shared"], 100, 3000, mod)
	for sort, want := range map[media.Sort]string{
		media.SortDuration: "[shared newer solo]",
		media.SortPlayed:   "[solo shared newer]",
	} {
		var got []string
		f := media.ListFilter{Sort: sort, Limit: 1}
		for range 5 {
			page, err := r.List(ctx, 1, f)
			if err != nil {
				t.Fatal(err)
			}
			if len(page) == 0 {
				break
			}
			got = append(got, page[0].Title)
			c := media.CursorAfter(page[0])
			f.After = &c
		}
		if fmt.Sprint(got) != want {
			t.Errorf("%s = %v; want %s", sort, got, want)
		}
	}
}
