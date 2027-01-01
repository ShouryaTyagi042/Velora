// Package repotest is the contract every media store must pass. memstore runs it always;
// postgres runs it against a real database when VELORA_TEST_DSN is set.
package repotest

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Store is a repository a scan can write to.
type Store interface {
	media.Repository
	media.Syncer
	media.Purger
}

func video(relPath, title, actor string) media.Media {
	m := media.Media{Fingerprint: media.IDFor(relPath), Kind: media.KindVideo, Title: title, RelPath: relPath,
		MimeType: "video/mp4", SizeBytes: 100, ModTime: time.Unix(1_700_000_000, 0).UTC()}
	if actor != "" {
		m.Actors = []media.ActorTag{{Name: actor, Source: media.ActorFromFolder}}
	}
	return m
}

func comic(relPath, title string, pages ...string) media.Media {
	return media.Media{Fingerprint: media.IDFor(relPath), Kind: media.KindComic, Title: title, RelPath: relPath,
		SizeBytes: int64(len(pages)), ModTime: time.Unix(1_700_000_000, 0).UTC(),
		Comic: &media.ComicMeta{PageCount: len(pages), Pages: pages}}
}

var t0 = time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

// The two accounts every fresh store must accept as owners (Postgres: users with ids 1 and 2).
const (
	owner int64 = 1
	other int64 = 2
)

// Run runs every contract test. fresh returns an empty store for each test, in which the
// accounts owner (1) and other (2) exist.
func Run(t *testing.T, fresh func(t *testing.T) Store) {
	tests := map[string]func(t *testing.T, s Store){
		"ListAndGet":                  testListAndGet,
		"RescanIsIdempotent":          testRescanIdempotent,
		"ManualActorSurvivesRescan":   testManualSurvivesRescan,
		"FolderWinsOverManual":        testFolderWins,
		"FolderRenameIsNewRecord":     testFolderRename,
		"MovedToMoviesRootLosesActor": testMovedToRoot,
		"MissingDropsOut":             testMissing,
		"AddActorRules":               testAddActorRules,
		"RemoveActorRules":            testRemoveActorRules,
		"KeysetPagination":            testPagination,
		"CountIgnoresPaging":          testCount,
		"SearchFindsActors":           testSearchActors,
		"OwnersAreSeparate":           testOwnersSeparate,
		"BinHidesAndRestores":         testBin,
		"PurgeOnlyFromTheBin":         testPurge,
		"SavedLists":                  testSaved,
		"Tags":                        testTags,
		"AnimeIsApart":                testAnime,
	}
	names := make([]string, 0, len(tests))
	for n := range tests {
		names = append(names, n)
	}
	slices.Sort(names)
	for _, n := range names {
		t.Run(n, func(t *testing.T) { tests[n](t, fresh(t)) })
	}
}

func sync(t *testing.T, s Store, at time.Time, items ...media.Media) media.SyncStats {
	t.Helper()
	st, err := s.Sync(context.Background(), owner, items, at)
	if err != nil {
		t.Fatalf("Sync: %v", err)
	}
	return st
}

func byTitle(t *testing.T, s Store, f media.ListFilter) map[string]media.Media {
	t.Helper()
	items, err := s.List(context.Background(), owner, f)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	out := map[string]media.Media{}
	for _, m := range items {
		out[m.Title] = m
	}
	return out
}

func actorNames(m media.Media) []string {
	var out []string
	for _, a := range m.Actors {
		out = append(out, a.Name+":"+string(a.Source))
	}
	slices.Sort(out)
	return out
}

func testListAndGet(t *testing.T, s Store) {
	ctx := context.Background()
	st := sync(t, s, t0, video("movies/A/b.mp4", "beta", "A"), video("movies/a.mp4", "Alpha", ""), comic("comics/C", "Comic", "1.png", "2.png", "10.png"))
	if st.Videos != 2 || st.Comics != 1 || st.Missing != 0 {
		t.Fatalf("stats = %+v", st)
	}
	items, _ := s.List(ctx, owner, media.ListFilter{})
	var titles []string
	for _, m := range items {
		titles = append(titles, m.Title)
	}
	if !slices.Equal(titles, []string{"Alpha", "beta", "Comic"}) {
		t.Fatalf("order = %v", titles)
	}
	if got := byTitle(t, s, media.ListFilter{Kind: media.KindComic}); len(got) != 1 || got["Comic"].Comic.PageCount != 3 {
		t.Fatalf("comic filter = %+v", got)
	}
	if got := byTitle(t, s, media.ListFilter{Actor: "A"}); len(got) != 1 || got["beta"].ID == "" {
		t.Fatalf("actor filter = %+v", got)
	}
	if got := byTitle(t, s, media.ListFilter{Query: "ALP"}); len(got) != 1 || got["Alpha"].ID == "" {
		t.Fatalf("search = %+v", got)
	}
	if got := byTitle(t, s, media.ListFilter{Query: "%"}); len(got) != 0 {
		t.Fatalf("search for a literal %% matched %+v", got)
	}

	c := byTitle(t, s, media.ListFilter{})["Comic"]
	got, err := s.Get(ctx, owner, c.ID)
	if err != nil || !slices.Equal(got.Comic.Pages, []string{"1.png", "2.png", "10.png"}) || got.RelPath != "comics/C" {
		t.Fatalf("Get comic = %+v, %v", got, err)
	}
	v := byTitle(t, s, media.ListFilter{})["beta"]
	got, _ = s.Get(ctx, owner, v.ID)
	if got.MimeType != "video/mp4" || got.SizeBytes != 100 || got.AddedAt.IsZero() || !slices.Equal(actorNames(got), []string{"A:folder"}) {
		t.Fatalf("Get video = %+v", got)
	}
	for _, id := range []string{"nope", "999999", ""} {
		if _, err := s.Get(ctx, owner, id); !errors.Is(err, media.ErrNotFound) {
			t.Errorf("Get(%q) err = %v", id, err)
		}
	}
}

func testRescanIdempotent(t *testing.T, s Store) {
	items := []media.Media{video("movies/A/x.mp4", "X", "A"), video("movies/A/y.mp4", "Y", "A"), comic("comics/C", "C", "1.png")}
	sync(t, s, t0, items...)
	before := byTitle(t, s, media.ListFilter{})
	sync(t, s, t0.Add(time.Hour), items...)
	after := byTitle(t, s, media.ListFilter{})
	for title, b := range before {
		a := after[title]
		if a.ID != b.ID || !a.AddedAt.Equal(b.AddedAt) || !slices.Equal(actorNames(a), actorNames(b)) {
			t.Errorf("%s changed: %+v -> %+v", title, b, a)
		}
	}
	actors, _ := s.ListActors(context.Background(), owner, false)
	if len(actors) != 1 || actors[0].Name != "A" || actors[0].VideoCount != 2 {
		t.Fatalf("actors = %+v", actors)
	}
}

func testManualSurvivesRescan(t *testing.T, s Store) {
	ctx := context.Background()
	v := video("movies/A/x.mp4", "X", "A")
	sync(t, s, t0, v)
	id := byTitle(t, s, media.ListFilter{})["X"].ID
	if _, err := s.AddActor(ctx, owner, id, "Manual M"); err != nil {
		t.Fatal(err)
	}
	sync(t, s, t0.Add(time.Hour), v)
	got, _ := s.Get(ctx, owner, id)
	if !slices.Equal(actorNames(got), []string{"A:folder", "Manual M:manual"}) {
		t.Fatalf("actors after rescan = %v", actorNames(got))
	}
	if l := byTitle(t, s, media.ListFilter{Actor: "Manual M"}); len(l) != 1 {
		t.Fatalf("?actor= manual = %v", l)
	}
	counts, _ := s.ListActors(ctx, owner, false)
	if len(counts) != 2 {
		t.Fatalf("ListActors = %+v", counts)
	}
}

func testFolderWins(t *testing.T, s Store) {
	ctx := context.Background()
	sync(t, s, t0, video("movies/x.mp4", "X", ""))
	id := byTitle(t, s, media.ListFilter{})["X"].ID
	if _, err := s.AddActor(ctx, owner, id, "B"); err != nil {
		t.Fatal(err)
	}
	// The same file now appears under movies/B/ — a different path, so a new record; its
	// folder link to B is folder-owned. And the original record with a manual B link…
	sync(t, s, t0.Add(time.Hour), video("movies/x.mp4", "X", "B")) // …gets B from the folder too
	got, _ := s.Get(ctx, owner, id)
	if !slices.Equal(actorNames(got), []string{"B:folder"}) {
		t.Fatalf("folder should win over manual: %v", actorNames(got))
	}
	if err := s.RemoveActor(ctx, owner, id, "B"); !errors.Is(err, media.ErrFolderActor) {
		t.Fatalf("remove folder-won link err = %v", err)
	}
}

func testFolderRename(t *testing.T, s Store) {
	ctx := context.Background()
	sync(t, s, t0, video("movies/Old Name/x.mp4", "X", "Old Name"))
	oldID := byTitle(t, s, media.ListFilter{})["X"].ID
	_, _ = s.AddActor(ctx, owner, oldID, "Manual")
	st := sync(t, s, t0.Add(time.Hour), video("movies/New Name/x.mp4", "X", "New Name"))
	if st.Missing != 1 {
		t.Fatalf("stats = %+v", st)
	}
	l := byTitle(t, s, media.ListFilter{})
	if len(l) != 1 || l["X"].ID == oldID || !slices.Equal(actorNames(l["X"]), []string{"New Name:folder"}) {
		t.Fatalf("after rename = %+v", l)
	}
	if _, err := s.Get(ctx, owner, oldID); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("old record visible: %v", err)
	}
	// Renamed back: the old record returns with its manual actor (never deleted, ADR 004).
	sync(t, s, t0.Add(2*time.Hour), video("movies/Old Name/x.mp4", "X", "Old Name"))
	got, err := s.Get(ctx, owner, oldID)
	if err != nil || !slices.Equal(actorNames(got), []string{"Manual:manual", "Old Name:folder"}) {
		t.Fatalf("restored = %v, %v", actorNames(got), err)
	}
}

func testMovedToRoot(t *testing.T, s Store) {
	// Same fingerprint can't move paths (fingerprint = path), so this is the "folder link
	// removed" case: the scanner reports the item with no folder actor.
	sync(t, s, t0, video("movies/A/x.mp4", "X", "A"))
	sync(t, s, t0.Add(time.Hour), video("movies/A/x.mp4", "X", ""))
	if got := byTitle(t, s, media.ListFilter{})["X"]; len(got.Actors) != 0 {
		t.Fatalf("actors = %v", actorNames(got))
	}
	if counts, _ := s.ListActors(context.Background(), owner, false); len(counts) != 0 {
		t.Fatalf("ListActors = %+v", counts)
	}
}

func testMissing(t *testing.T, s Store) {
	sync(t, s, t0, video("movies/A/x.mp4", "X", "A"), video("movies/A/y.mp4", "Y", "A"))
	st := sync(t, s, t0.Add(time.Hour), video("movies/A/y.mp4", "Y", "A"))
	if st.Missing != 1 {
		t.Fatalf("stats = %+v", st)
	}
	if l := byTitle(t, s, media.ListFilter{}); len(l) != 1 {
		t.Fatalf("list = %v", l)
	}
	counts, _ := s.ListActors(context.Background(), owner, false)
	if len(counts) != 1 || counts[0].VideoCount != 1 {
		t.Fatalf("missing video still counted: %+v", counts)
	}
	if st := sync(t, s, t0.Add(2*time.Hour), video("movies/A/y.mp4", "Y", "A")); st.Missing != 0 {
		t.Fatalf("already-missing counted again: %+v", st)
	}
}

func testAddActorRules(t *testing.T, s Store) {
	ctx := context.Background()
	sync(t, s, t0, video("movies/A/x.mp4", "X", "A"), comic("comics/C", "C", "1.png"))
	l := byTitle(t, s, media.ListFilter{})
	m, err := s.AddActor(ctx, owner, l["X"].ID, "M")
	if err != nil || !slices.Equal(actorNames(m), []string{"A:folder", "M:manual"}) {
		t.Fatalf("add = %v, %v", actorNames(m), err)
	}
	m, err = s.AddActor(ctx, owner, l["X"].ID, "M")
	if err != nil || len(m.Actors) != 2 {
		t.Fatalf("repeat add = %v, %v", actorNames(m), err)
	}
	m, err = s.AddActor(ctx, owner, l["X"].ID, "A") // already the folder actor: unchanged, still folder
	if err != nil || !slices.Equal(actorNames(m), []string{"A:folder", "M:manual"}) {
		t.Fatalf("add folder name = %v, %v", actorNames(m), err)
	}
	if _, err := s.AddActor(ctx, owner, l["C"].ID, "M"); !errors.Is(err, media.ErrNotVideo) {
		t.Fatalf("comic err = %v", err)
	}
	if _, err := s.AddActor(ctx, owner, "424242", "M"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("unknown err = %v", err)
	}
}

func testRemoveActorRules(t *testing.T, s Store) {
	ctx := context.Background()
	sync(t, s, t0, video("movies/A/x.mp4", "X", "A"))
	id := byTitle(t, s, media.ListFilter{})["X"].ID
	_, _ = s.AddActor(ctx, owner, id, "M")
	if err := s.RemoveActor(ctx, owner, id, "M"); err != nil {
		t.Fatalf("remove manual: %v", err)
	}
	if got, _ := s.Get(ctx, owner, id); !slices.Equal(actorNames(got), []string{"A:folder"}) {
		t.Fatalf("after remove = %v", actorNames(got))
	}
	if err := s.RemoveActor(ctx, owner, id, "A"); !errors.Is(err, media.ErrFolderActor) {
		t.Fatalf("remove folder err = %v", err)
	}
	if err := s.RemoveActor(ctx, owner, id, "M"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("remove gone link err = %v", err)
	}
	if err := s.RemoveActor(ctx, owner, "424242", "M"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("remove unknown media err = %v", err)
	}
}

func testCount(t *testing.T, s Store) {
	ctx := context.Background()
	sync(t, s, t0, video("movies/A/x.mp4", "X", "A"), video("movies/A/y.mp4", "Y", "A"), comic("comics/C", "C", "1.png"))
	first, _ := s.List(ctx, owner, media.ListFilter{Limit: 1})
	after := media.CursorAfter(first[0])
	for _, c := range []struct {
		f    media.ListFilter
		want int
	}{
		{media.ListFilter{}, 3},
		{media.ListFilter{Limit: 1, After: &after}, 3},
		{media.ListFilter{Kind: media.KindVideo}, 2},
		{media.ListFilter{Actor: "A", Query: "y"}, 1},
		{media.ListFilter{Actor: "nobody"}, 0},
	} {
		if n, err := s.Count(ctx, owner, c.f); err != nil || n != c.want {
			t.Errorf("Count(%+v) = %d, %v; want %d", c.f, n, err, c.want)
		}
	}
	if n, _ := s.Count(ctx, other, media.ListFilter{}); n != 0 {
		t.Errorf("another owner counts %d", n)
	}
}

func testSearchActors(t *testing.T, s Store) {
	sync(t, s, t0, video("movies/Ada Marsh/x.mp4", "X", "Ada Marsh"), video("movies/ada.mp4", "Canada", ""), video("movies/z.mp4", "Z", ""))
	if l := byTitle(t, s, media.ListFilter{Query: "ADA"}); len(l) != 2 || l["X"].ID == "" || l["Canada"].ID == "" {
		t.Fatalf("q=ADA = %v", l)
	}
	if l := byTitle(t, s, media.ListFilter{Query: "%"}); len(l) != 0 {
		t.Fatalf("q=%% is a wildcard: %v", l)
	}
}

func testAnime(t *testing.T, s Store) {
	ctx := context.Background()
	episode := func(relPath, title string) media.Media {
		m := video("me/anime/Moon/"+relPath, title, "Moon")
		m.Anime = true
		return m
	}
	sync(t, s, t0, video("me/movies/Moon/x.mp4", "Part 10", "Moon"), video("me/movies/A/y.mp4", "Part 2", "A"), comic("me/comics/C", "C", "1.png"),
		episode("Season 2/01.mp4", "01"), episode("Season 1/10.mp4", "10"), episode("Season 1/2.mp4", "2"), episode("Season 10/1.mp4", "1"))
	for kind, want := range map[media.Kind]string{
		"":              "", // how the kinds mix is up to the store's collation
		media.KindVideo: "[Part 2 Part 10]",
		media.KindAnime: "[2 10 01 1]",
		media.AllVideo:  "",
		media.KindComic: "[C]",
	} {
		f := media.ListFilter{Kind: kind, Sort: media.SortTitle}
		all := titles(t, s, owner, f)
		if want != "" && fmt.Sprint(all) != want {
			t.Errorf("%q: %v, want %s", kind, all, want)
		}
		if n, err := s.Count(ctx, owner, f); err != nil || n != len(all) {
			t.Errorf("%q: count %d, %v", kind, n, err)
		}
		var paged []string
		for f.Limit = 1; len(paged) <= len(all); {
			page, err := s.List(ctx, owner, f)
			if err != nil {
				t.Fatal(err)
			}
			if len(page) == 0 {
				break
			}
			paged = append(paged, page[0].Title)
			c := media.CursorAfter(page[0])
			f.After = &c
		}
		if fmt.Sprint(paged) != fmt.Sprint(all) {
			t.Errorf("%q: paged %v, want %v", kind, paged, all)
		}
	}
	// One name in both: each side counts its own.
	for anime, want := range map[bool]string{false: "[A 1 Moon 1]", true: "[Moon 4]"} {
		l, err := s.ListActors(ctx, owner, anime)
		var got []any
		for _, a := range l {
			got = append(got, a.Name, a.VideoCount)
		}
		if err != nil || fmt.Sprint(got) != want {
			t.Errorf("anime %v: %v, %v", anime, got, err)
		}
	}
}

func testPagination(t *testing.T, s Store) {
	ctx := context.Background()
	var items []media.Media
	for i := range 7 {
		items = append(items, video(fmt.Sprintf("movies/v%d.mp4", i), fmt.Sprintf("Title %c", 'G'-i), ""))
	}
	items = append(items, video("movies/dup.mp4", "title c", "")) // same lower(title) as "Title C": id breaks the tie
	for i, m := range items {
		sync(t, s, t0.Add(time.Duration(i)*time.Minute), append(items[:i:i], m)...) // added one by one: distinct added_at
	}
	for _, sort := range []media.Sort{media.SortTitle, media.SortRecent, media.SortDuration, media.SortPlayed} {
		for _, reverse := range []bool{false, true} {
			all, _ := s.List(ctx, owner, media.ListFilter{Sort: sort, Reverse: reverse})
			if len(all) != 8 {
				t.Fatalf("%s: %d items", sort, len(all))
			}
			if reverse {
				forward, _ := s.List(ctx, owner, media.ListFilter{Sort: sort})
				for i := range all {
					if all[i].ID != forward[len(forward)-1-i].ID {
						t.Fatalf("%s reversed: at %d %s, want %s", sort, i, all[i].Title, forward[len(forward)-1-i].Title)
					}
				}
			}
			var paged []media.Media
			f := media.ListFilter{Sort: sort, Reverse: reverse, Limit: 3}
			for range 10 {
				page, err := s.List(ctx, owner, f)
				if err != nil {
					t.Fatal(err)
				}
				paged = append(paged, page...)
				if len(page) < 3 {
					break
				}
				c := media.CursorAfter(page[len(page)-1])
				f.After = &c
			}
			if len(paged) != len(all) {
				t.Fatalf("%s: paged %d items, want %d", sort, len(paged), len(all))
			}
			for i := range all {
				if paged[i].ID != all[i].ID {
					t.Fatalf("%s (reverse %v): page order differs at %d: %s vs %s", sort, reverse, i, paged[i].Title, all[i].Title)
				}
			}
		}
	}
	orders := map[string]bool{}
	for range 20 { // 8 items: twenty equal shuffles don't happen
		got := titles(t, s, owner, media.ListFilter{Sort: media.SortRandom})
		orders[fmt.Sprint(got)] = true
		slices.Sort(got)
		if len(slices.Compact(got)) != 8 {
			t.Fatalf("random: %v", got)
		}
	}
	if len(orders) < 2 {
		t.Fatal("random: always the same order")
	}
	if got := titles(t, s, owner, media.ListFilter{Sort: media.SortRandom, Limit: 3}); len(got) != 3 {
		t.Fatalf("random, 3: %v", got)
	}
	recent, _ := s.List(ctx, owner, media.ListFilter{Sort: media.SortRecent, Limit: 1})
	if recent[0].Title != "title c" {
		t.Fatalf("most recent = %q", recent[0].Title)
	}
}

// Each owner sees only their own items; one owner's scan never marks another's missing; and
// another owner's id is ErrNotFound, never a hint that it exists.
func testOwnersSeparate(t *testing.T, s Store) {
	ctx := context.Background()
	mine := video("me/movies/A/a.mp4", "Mine", "A")
	theirs := video("you/movies/A/a.mp4", "Theirs", "A")
	if _, err := s.Sync(ctx, owner, []media.Media{mine}, t0); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Sync(ctx, other, []media.Media{theirs, comic("you/comics/C", "Their comic", "1.png")}, t0); err != nil {
		t.Fatal(err)
	}
	if l := byTitle(t, s, media.ListFilter{}); len(l) != 1 || l["Mine"].ID == "" {
		t.Fatalf("owner lists %v", l)
	}
	otherItems, _ := s.List(ctx, other, media.ListFilter{})
	if len(otherItems) != 2 {
		t.Fatalf("other lists %d items, want 2", len(otherItems))
	}
	theirID := ""
	for _, m := range otherItems {
		if m.Title == "Theirs" {
			theirID = m.ID
		}
		if m.OwnerID != other {
			t.Fatalf("%s: OwnerID = %d", m.Title, m.OwnerID)
		}
	}
	if _, err := s.Get(ctx, owner, theirID); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("Get of another owner's item: %v", err)
	}
	if _, err := s.AddActor(ctx, owner, theirID, "M"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("AddActor on another owner's item: %v", err)
	}
	if err := s.RemoveActor(ctx, owner, theirID, "A"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("RemoveActor on another owner's item: %v", err)
	}
	if counts, _ := s.ListActors(ctx, owner, false); len(counts) != 1 || counts[0].VideoCount != 1 {
		t.Fatalf("owner's actor counts include another owner's videos: %+v", counts)
	}
	// The owner's library emptied: only their item goes missing.
	if st, err := s.Sync(ctx, owner, nil, t0.Add(time.Hour)); err != nil || st.Missing != 1 {
		t.Fatalf("Sync(empty) = %+v, %v", st, err)
	}
	if after, _ := s.List(ctx, other, media.ListFilter{}); len(after) != 2 {
		t.Fatalf("one owner's scan hid another's items: %d left", len(after))
	}
}
