package repotest

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

func binTitles(t *testing.T, s Store, who int64) []string {
	t.Helper()
	items, err := s.ListBin(context.Background(), who)
	if err != nil {
		t.Fatal(err)
	}
	out := []string{}
	for _, m := range items {
		if m.BinnedAt == nil {
			t.Fatalf("%s in the bin without a time", m.Title)
		}
		out = append(out, m.Title)
	}
	return out
}

func testBin(t *testing.T, s Store) {
	ctx := context.Background()
	x, y := video("movies/A/x.mp4", "X", "A"), video("movies/A/y.mp4", "Y", "A")
	sync(t, s, t0, x, y, comic("comics/C", "C", "1.png"))
	l := byTitle(t, s, media.ListFilter{})
	id := l["X"].ID

	if err := s.MoveToBin(ctx, other, id); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("another owner binned it: %v", err)
	}
	if err := s.MoveToBin(ctx, owner, l["C"].ID); !errors.Is(err, media.ErrNotVideo) {
		t.Fatalf("comic: %v", err)
	}
	for range 2 { // idempotent
		if err := s.MoveToBin(ctx, owner, id); err != nil {
			t.Fatal(err)
		}
	}
	// Still hidden after a rescan that sees the file.
	sync(t, s, t0.Add(time.Hour), x, y, comic("comics/C", "C", "1.png"))
	if l := byTitle(t, s, media.ListFilter{}); len(l) != 2 || l["X"].ID != "" {
		t.Fatalf("list = %v", l)
	}
	if _, err := s.Get(ctx, owner, id); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("Get: %v", err)
	}
	if _, err := s.AddActor(ctx, owner, id, "M"); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("AddActor: %v", err)
	}
	if n, _ := s.ListActors(ctx, owner, false); len(n) != 1 || n[0].VideoCount != 1 {
		t.Fatalf("actor counts = %+v", n)
	}
	if got := binTitles(t, s, owner); len(got) != 1 || got[0] != "X" {
		t.Fatalf("bin = %v", got)
	}
	if got := binTitles(t, s, other); len(got) != 0 {
		t.Fatalf("other's bin = %v", got)
	}
	if m, err := s.GetBinned(ctx, owner, id); err != nil || m.Title != "X" {
		t.Fatalf("GetBinned = %+v, %v", m, err)
	}
	if _, err := s.GetBinned(ctx, other, id); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("other GetBinned: %v", err)
	}
	if _, err := s.GetBinned(ctx, owner, l["Y"].ID); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("GetBinned of a visible item: %v", err)
	}

	if err := s.Restore(ctx, other, id); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("other restored it: %v", err)
	}
	for range 2 {
		if err := s.Restore(ctx, owner, id); err != nil {
			t.Fatal(err)
		}
	}
	if m, err := s.Get(ctx, owner, id); err != nil || m.BinnedAt != nil || len(binTitles(t, s, owner)) != 0 {
		t.Fatalf("restored = %+v, %v", m, err)
	}
	// A binned file that vanishes from disk leaves the bin.
	s.MoveToBin(ctx, owner, id)
	sync(t, s, t0.Add(2*time.Hour), y)
	if got := binTitles(t, s, owner); len(got) != 0 {
		t.Fatalf("missing file still in the bin: %v", got)
	}
}

func testPurge(t *testing.T, s Store) {
	ctx := context.Background()
	sync(t, s, t0, video("movies/A/x.mp4", "X", "A"), video("movies/A/y.mp4", "Y", "A"))
	l := byTitle(t, s, media.ListFilter{})
	id := l["X"].ID
	never := func(string) error { t.Fatal("remove called"); return nil }
	if _, err := s.Purge(ctx, owner, id, never); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("purge of a visible item: %v", err)
	}
	s.MoveToBin(ctx, owner, id)
	if _, err := s.Purge(ctx, other, id, never); !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("purge by another owner: %v", err)
	}
	boom := errors.New("read-only")
	if _, err := s.Purge(ctx, owner, id, func(string) error { return boom }); !errors.Is(err, boom) {
		t.Fatalf("remove error lost: %v", err)
	}
	if got := binTitles(t, s, owner); len(got) != 1 {
		t.Fatalf("a failed purge lost the item: %v", got)
	}
	var removed []string
	if _, err := s.Purge(ctx, owner, id, func(p string) error { removed = append(removed, p); return nil }); err != nil {
		t.Fatal(err)
	}
	if len(removed) != 1 || removed[0] != "movies/A/x.mp4" {
		t.Fatalf("removed %v", removed)
	}
	if got := binTitles(t, s, owner); len(got) != 0 || len(byTitle(t, s, media.ListFilter{})) != 1 {
		t.Fatalf("after purge: bin %v", got)
	}
}
