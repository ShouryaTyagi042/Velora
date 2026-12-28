package memstore

import (
	"context"
	"errors"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

func TestGet(t *testing.T) {
	s := New(media.Media{ID: "a", Title: "Alpha", Kind: media.KindVideo})

	got, err := s.Get(context.Background(), "a")
	if err != nil || got.Title != "Alpha" {
		t.Fatalf("Get(a) = %+v, %v; want Alpha, nil", got, err)
	}

	_, err = s.Get(context.Background(), "missing")
	if !errors.Is(err, media.ErrNotFound) {
		t.Fatalf("Get(missing) err = %v; want ErrNotFound", err)
	}
}

func TestListSortedAndCopied(t *testing.T) {
	s := New(
		media.Media{ID: "2", Title: "beta"},
		media.Media{ID: "1", Title: "Alpha"},
		media.Media{ID: "3", Title: "Gamma"},
	)

	got, err := s.List(context.Background(), media.ListFilter{})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"Alpha", "beta", "Gamma"}
	for i, m := range got {
		if m.Title != want[i] {
			t.Fatalf("List()[%d] = %q; want %q", i, m.Title, want[i])
		}
	}

	got[0].Title = "changed"
	again, _ := s.List(context.Background(), media.ListFilter{})
	if again[0].Title != "Alpha" {
		t.Fatal("mutating the returned slice changed the store")
	}
}

func TestSyncSwapsAndKeepsAddedAt(t *testing.T) {
	ctx := context.Background()
	s := New()
	if err := s.Sync(ctx, []media.Media{{ID: "a", Title: "A", Actors: []media.ActorTag{{Name: "X", Source: media.ActorFromFolder}}}}); err != nil {
		t.Fatal(err)
	}
	first, _ := s.Get(ctx, "a")
	if first.AddedAt.IsZero() {
		t.Fatal("AddedAt not set")
	}

	_ = s.Sync(ctx, []media.Media{{ID: "a", Title: "A2"}, {ID: "b", Title: "B"}})
	again, _ := s.Get(ctx, "a")
	if again.Title != "A2" || !again.AddedAt.Equal(first.AddedAt) {
		t.Fatalf("after resync: %+v", again)
	}

	_ = s.Sync(ctx, []media.Media{{ID: "b", Title: "B"}})
	if _, err := s.Get(ctx, "a"); !errors.Is(err, media.ErrNotFound) {
		t.Fatal("removed item still present")
	}
}

func TestListActorFilter(t *testing.T) {
	s := New(
		media.Media{ID: "1", Title: "A", Actors: []media.ActorTag{{Name: "Keanu", Source: media.ActorFromFolder}}},
		media.Media{ID: "2", Title: "B"},
	)
	got, _ := s.List(context.Background(), media.ListFilter{Actor: "Keanu"})
	if len(got) != 1 || got[0].ID != "1" {
		t.Fatalf("got %+v", got)
	}
}
