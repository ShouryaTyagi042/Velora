package library

import (
	"context"
	"errors"
	"testing"
	"testing/fstest"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func TestUnmountedLibraryChangesNothing(t *testing.T) {
	store := memstore.New()
	lib := &Library{FS: fstest.MapFS{"movies/A/x.mp4": {Data: []byte("x")}}, Store: store}
	if _, err := lib.Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	lib.FS = fstest.MapFS{} // the drive went away: an empty mount point
	if _, err := lib.Scan(context.Background()); !errors.Is(err, ErrNotMounted) {
		t.Fatalf("err = %v", err)
	}
	items, _ := store.List(context.Background(), media.ListFilter{})
	if len(items) != 1 {
		t.Fatalf("an unmounted drive hid the library: %d items", len(items))
	}
	// An empty but present library is legitimate: everything goes missing.
	lib.FS = fstest.MapFS{"movies/.keep": {Data: nil}, "comics/.keep": {Data: nil}}
	if _, err := lib.Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	if items, _ := store.List(context.Background(), media.ListFilter{}); len(items) != 0 {
		t.Fatalf("emptied library still lists %d", len(items))
	}
	_ = time.Second
}
