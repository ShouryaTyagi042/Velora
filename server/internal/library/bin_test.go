package library

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func TestBinDelete(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	movies := filepath.Join(dir, "shourya", "movies", "A")
	os.MkdirAll(movies, 0o755)
	for _, n := range []string{"x.mp4", "y.mp4", "z.mp4", "w.mp4"} {
		os.WriteFile(filepath.Join(movies, n), []byte("v"), 0o644)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	store := memstore.New()
	lib := &Library{Store: store, Users: team, FS: root.FS()}
	bin := &Bin{Library: lib, Store: store, Media: root}
	if _, err := lib.Scan(ctx); err != nil {
		t.Fatal(err)
	}
	ids := map[string]string{}
	items, _ := store.List(ctx, shourya.ID, media.ListFilter{})
	for _, m := range items {
		ids[m.Title] = m.ID
	}
	exists := func(n string) bool { _, err := os.Stat(filepath.Join(movies, n)); return err == nil }

	// Not in the bin: the file stays.
	if err := bin.Delete(ctx, shourya.ID, ids["x"]); !errors.Is(err, media.ErrNotFound) || !exists("x.mp4") {
		t.Fatalf("deleted without the bin: %v", err)
	}
	for _, n := range []string{"x", "z", "w"} {
		if err := store.MoveToBin(ctx, shourya.ID, ids[n]); err != nil {
			t.Fatal(err)
		}
	}
	if err := bin.Delete(ctx, guest.ID, ids["x"]); !errors.Is(err, media.ErrNotFound) || !exists("x.mp4") {
		t.Fatalf("deleted by another account: %v", err)
	}
	if err := bin.Delete(ctx, shourya.ID, ids["x"]); err != nil || exists("x.mp4") || !exists("y.mp4") {
		t.Fatalf("delete: %v", err)
	}
	// Someone removed the file by hand first: deleting still clears the entry.
	os.Remove(filepath.Join(movies, "z.mp4"))
	if err := bin.Delete(ctx, shourya.ID, ids["z"]); err != nil {
		t.Fatal(err)
	}
	// A folder the server can't write to: refused, and the item stays in the bin.
	os.Chmod(movies, 0o555)
	err = bin.Delete(ctx, shourya.ID, ids["w"])
	os.Chmod(movies, 0o755)
	if os.Geteuid() != 0 && (!errors.Is(err, ErrReadOnly) || !exists("w.mp4")) {
		t.Fatalf("read-only: %v", err)
	}
	// The drive is gone: refused too, or the film would be back at the next mount.
	os.Rename(filepath.Join(dir, "shourya"), filepath.Join(dir, "away"))
	if err := bin.Delete(ctx, shourya.ID, ids["w"]); !errors.Is(err, ErrOffline) {
		t.Fatalf("unmounted: %v", err)
	}
	os.Rename(filepath.Join(dir, "away"), filepath.Join(dir, "shourya"))
	if left, _ := store.ListBin(ctx, shourya.ID); len(left) != 1 || left[0].Title != "w" {
		t.Fatalf("bin = %+v", left)
	}
	if _, err := lib.Scan(ctx); err != nil {
		t.Fatal(err)
	}
	if got := titles(t, store, shourya.ID); len(got) != 1 || got[0] != "y" {
		t.Fatalf("after rescan: %v", got)
	}
}
