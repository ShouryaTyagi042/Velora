package repotest

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

func titles(t *testing.T, s Store, who int64, f media.ListFilter) []string {
	t.Helper()
	items, err := s.List(context.Background(), who, f)
	if err != nil {
		t.Fatal(err)
	}
	out := []string{}
	for _, m := range items {
		out = append(out, m.Title)
	}
	return out
}

func testSaved(t *testing.T, s Store) {
	ctx := context.Background()
	all := []media.Media{video("movies/A/x.mp4", "X", "A"), video("movies/A/y.mp4", "Y", "A"), comic("comics/C", "C", "1.png")}
	sync(t, s, t0, all...)
	l := byTitle(t, s, media.ListFilter{})
	set := func(who int64, title string, list media.SavedList, on bool) error {
		time.Sleep(time.Millisecond) // so that no two have the same time
		return s.SetSaved(ctx, who, l[title].ID, list, on)
	}
	if err := set(other, "X", media.Favorites, true); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("another owner: %v", err)
	}
	for _, title := range []string{"X", "C", "Y", "X"} { // X again: it keeps its place
		if err := set(owner, title, media.Favorites, true); err != nil {
			t.Fatal(err)
		}
	}
	if err := set(owner, "Y", media.WatchLater, true); err != nil {
		t.Fatal(err)
	}
	sync(t, s, t0.Add(time.Hour), all...) // a rescan leaves them alone

	favorites := media.ListFilter{List: media.Favorites, Sort: media.SortSaved}
	if got := titles(t, s, owner, favorites); !slices.Equal(got, []string{"Y", "C", "X"}) {
		t.Fatalf("favorites = %v", got)
	}
	page := favorites
	page.Limit = 1
	var paged []string
	for {
		items, err := s.List(ctx, owner, page)
		if err != nil {
			t.Fatal(err)
		}
		if len(items) == 0 {
			break
		}
		paged = append(paged, items[0].Title)
		c := media.CursorAfter(items[0])
		page.After = &c
	}
	if !slices.Equal(paged, []string{"Y", "C", "X"}) {
		t.Fatalf("paged = %v", paged)
	}
	if got := titles(t, s, owner, media.ListFilter{List: media.WatchLater}); !slices.Equal(got, []string{"Y"}) {
		t.Fatalf("watch later = %v", got)
	}
	if n, err := s.Count(ctx, owner, media.ListFilter{List: media.Favorites, Kind: media.KindVideo}); err != nil || n != 2 {
		t.Fatalf("count = %d, %v", n, err)
	}
	if m, _ := s.Get(ctx, owner, l["Y"].ID); !m.Favorite || !m.WatchLater {
		t.Fatalf("Y = %+v", m)
	}
	for range 2 {
		if err := set(owner, "Y", media.Favorites, false); err != nil {
			t.Fatal(err)
		}
	}
	if m, _ := s.Get(ctx, owner, l["Y"].ID); m.Favorite || !m.WatchLater {
		t.Fatalf("Y = %+v", m)
	}
}

func testTags(t *testing.T, s Store) {
	ctx := context.Background()
	all := []media.Media{video("movies/A/x.mp4", "X", "A"), video("movies/A/y.mp4", "Y", "A"), comic("comics/C", "C", "1.png")}
	sync(t, s, t0, all...)
	l := byTitle(t, s, media.ListFilter{})
	add := func(title, name string) media.Media {
		t.Helper()
		m, err := s.AddTag(ctx, owner, l[title].ID, name)
		if err != nil {
			t.Fatal(err)
		}
		return m
	}
	if _, err := s.AddTag(ctx, other, l["X"].ID, "No"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("another owner: %v", err)
	}
	add("X", "Road trip")
	add("X", "comedy")
	if m := add("C", "Comedy"); !slices.Equal(m.Tags, []string{"comedy"}) {
		t.Fatalf("not the existing tag: %v", m.Tags)
	}
	if m := add("X", "COMEDY"); !slices.Equal(m.Tags, []string{"comedy", "Road trip"}) {
		t.Fatalf("twice: %v", m.Tags)
	}
	sync(t, s, t0.Add(time.Hour), all...)

	list, err := s.ListTags(ctx, owner)
	if err != nil || len(list) != 2 || list[0].Name != "comedy" || list[0].Count != 2 || list[1].Count != 1 {
		t.Fatalf("tags = %+v, %v", list, err)
	}
	if c := list[0].Cover; c == nil || c.MediaID != l["C"].ID {
		t.Fatalf("cover = %+v", c)
	}
	if list, _ := s.ListTags(ctx, other); len(list) != 0 {
		t.Fatalf("other's tags = %+v", list)
	}
	for _, f := range []media.ListFilter{{Tag: "Comedy"}, {Query: "omed"}} {
		if got := titles(t, s, owner, f); !slices.Equal(got, []string{"C", "X"}) {
			t.Fatalf("%+v = %v", f, got)
		}
	}
	if err := s.RemoveTag(ctx, owner, l["Y"].ID, "comedy"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("not on it: %v", err)
	}
	if err := s.RemoveTag(ctx, owner, l["X"].ID, "ROAD TRIP"); err != nil {
		t.Fatal(err)
	}
	if list, _ := s.ListTags(ctx, owner); len(list) != 1 {
		t.Fatalf("an unused tag is still listed: %+v", list)
	}
	if m := add("Y", "road Trip"); !slices.Equal(m.Tags, []string{"road Trip"}) {
		t.Fatalf("a forgotten tag kept its spelling: %v", m.Tags)
	}
}
