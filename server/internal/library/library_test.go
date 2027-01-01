package library

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

type users []auth.User

func (u users) ListUsers(context.Context) ([]auth.User, error) { return u, nil }

var (
	shourya = auth.User{ID: 1, Username: "shourya"}
	guest   = auth.User{ID: 2, Username: "guest"}
	team    = users{shourya, guest}
)

func titles(t *testing.T, s *memstore.Store, owner int64) []string {
	t.Helper()
	items, err := s.List(context.Background(), owner, media.ListFilter{})
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, m := range items {
		out = append(out, m.Title)
	}
	return out
}

func hasWarning(rep Report, sub string) bool {
	return slices.ContainsFunc(rep.Warnings, func(w string) bool { return strings.Contains(w, sub) })
}

func TestFoldersBelongToAccounts(t *testing.T) {
	store := memstore.New()
	lib := &Library{Store: store, Users: team, FS: fstest.MapFS{
		"Shourya/movies/A/mine.mp4":  {Data: []byte("x")}, // folder name matches ignoring case
		"Shourya/comics/C/1.png":     {Data: []byte("x")},
		"guest/movies/A/mine.mp4":    {Data: []byte("x")}, // same relative path, another account
		"guest/movies/theirs.mp4":    {Data: []byte("x")},
		"stranger/movies/x.mp4":      {Data: []byte("x")},
		"movies/old-layout.mp4":      {Data: []byte("x")},
		"notes.txt":                  {Data: []byte("x")},
		".DS_Store":                  {Data: []byte("x")},
		"shourya/movies/twin.mp4":    {Data: []byte("x")}, // a second folder for the same account
		"Shourya/movies/.hidden.mp4": {Data: []byte("x")},
	}}
	rep, err := lib.Scan(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if rep.Accounts != 2 || rep.Videos != 3 || rep.Comics != 1 {
		t.Fatalf("report = %+v", rep)
	}
	if got := titles(t, store, shourya.ID); !slices.Equal(got, []string{"C", "mine"}) {
		t.Fatalf("shourya sees %v", got)
	}
	if got := titles(t, store, guest.ID); !slices.Equal(got, []string{"mine", "theirs"}) {
		t.Fatalf("guest sees %v", got)
	}
	for _, w := range []string{`no account named "stranger"`, "movies/: media now lives in <username>/movies/",
		"notes.txt: not inside an account folder", `shourya/: Shourya/ is already the folder of account "shourya"`} {
		if !hasWarning(rep, w) {
			t.Errorf("no warning %q in %q", w, rep.Warnings)
		}
	}
	// Paths (and so ids) are relative to the root: the two "mine.mp4" are different items.
	mine, _ := store.List(context.Background(), shourya.ID, media.ListFilter{Kind: media.KindVideo})
	theirs, _ := store.List(context.Background(), guest.ID, media.ListFilter{Query: "mine"})
	if mine[0].ID == theirs[0].ID || mine[0].RelPath != "Shourya/movies/A/mine.mp4" {
		t.Fatalf("ids %s / %s, path %s", mine[0].ID, theirs[0].ID, mine[0].RelPath)
	}
	if mine[0].Actors[0].Name != "A" {
		t.Fatalf("folder actor = %+v", mine[0].Actors)
	}
}

func TestUnmountedLibraryChangesNothing(t *testing.T) {
	store := memstore.New()
	lib := &Library{FS: fstest.MapFS{"shourya/movies/A/x.mp4": {Data: []byte("x")}}, Store: store, Users: team}
	if _, err := lib.Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	lib.FS = fstest.MapFS{} // the drive went away: an empty mount point
	if _, err := lib.Scan(context.Background()); !errors.Is(err, ErrNotMounted) {
		t.Fatalf("err = %v", err)
	}
	lib.FS = fstest.MapFS{"shourya/.keep": {}} // the account folder is there, but empty
	if _, err := lib.Scan(context.Background()); !errors.Is(err, ErrNotMounted) {
		t.Fatalf("err = %v", err)
	}
	if got := titles(t, store, shourya.ID); len(got) != 1 {
		t.Fatalf("an unmounted drive hid the library: %v", got)
	}
	// An empty but present library is legitimate: everything goes missing.
	lib.FS = fstest.MapFS{"shourya/movies/.keep": {}, "shourya/comics/.keep": {}}
	if _, err := lib.Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	if got := titles(t, store, shourya.ID); len(got) != 0 {
		t.Fatalf("emptied library still lists %v", got)
	}
}

// One account's folder emptying out (or vanishing) leaves the other accounts alone.
func TestAccountsSyncIndependently(t *testing.T) {
	store := memstore.New()
	lib := &Library{Store: store, Users: team, FS: fstest.MapFS{
		"shourya/movies/a.mp4": {Data: []byte("x")},
		"guest/movies/b.mp4":   {Data: []byte("x")},
	}}
	if _, err := lib.Scan(context.Background()); err != nil {
		t.Fatal(err)
	}
	lib.FS = fstest.MapFS{"shourya/movies/a.mp4": {Data: []byte("x")}, "guest/.keep": {}}
	rep, err := lib.Scan(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if !hasWarning(rep, "guest/: no movies/, anime/ or comics/ folder, left as it was") || rep.Missing != 0 {
		t.Fatalf("report = %+v", rep)
	}
	if got := titles(t, store, guest.ID); !slices.Equal(got, []string{"b"}) {
		t.Fatalf("guest's library changed: %v", got)
	}
}

func TestScanUserScansOnlyThatAccount(t *testing.T) {
	store := memstore.New()
	lib := &Library{Store: store, Users: team, FS: fstest.MapFS{
		"shourya/movies/a.mp4": {Data: []byte("x")},
		"guest/movies/b.mp4":   {Data: []byte("x")},
		"stranger/movies/c":    {Data: []byte("x")},
	}}
	rep, err := lib.ScanUser(context.Background(), guest.ID)
	if err != nil {
		t.Fatal(err)
	}
	if rep.Accounts != 1 || rep.Videos != 1 || len(rep.Warnings) != 0 {
		t.Fatalf("report = %+v (no other account's warnings belong here)", rep)
	}
	if got := titles(t, store, shourya.ID); len(got) != 0 {
		t.Fatalf("a guest scan synced shourya: %v", got)
	}
	if _, err := lib.ScanUser(context.Background(), 99); !errors.Is(err, ErrNoFolder) {
		t.Fatalf("unknown account: %v", err)
	}
	noFolder := &Library{Store: store, Users: team, FS: fstest.MapFS{"shourya/movies/a.mp4": {Data: []byte("x")}}}
	if _, err := noFolder.ScanUser(context.Background(), guest.ID); !errors.Is(err, ErrNoFolder) {
		t.Fatalf("account without a folder: %v", err)
	}
}

func TestMounted(t *testing.T) {
	if Mounted(fstest.MapFS{}) || Mounted(fstest.MapFS{"movies/x.mp4": {}}) || Mounted(fstest.MapFS{"x/notes": {}}) {
		t.Fatal("not an account library")
	}
	if !Mounted(fstest.MapFS{"anyone/comics/c/1.png": {}}) {
		t.Fatal("an account folder with comics/ is a mounted library")
	}
}

func TestSummaryDropsWarnings(t *testing.T) {
	if s := (Report{Videos: 2, Warnings: []string{"guest/movies/x: secret"}}).Summary(); len(s.Warnings) != 0 || s.Videos != 2 {
		t.Fatalf("summary = %+v", s)
	}
}
