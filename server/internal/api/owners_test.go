package api

import (
	"context"
	"net/http"
	"os"
	"sync"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/jobs"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

// recordingScanner remembers which accounts were scanned.
type recordingScanner struct {
	mu    sync.Mutex
	users []int64
}

func (s *recordingScanner) ScanUser(_ context.Context, id int64) (library.Report, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.users = append(s.users, id)
	return library.Report{Accounts: 1, Warnings: []string{"private path"}}, nil
}

// Two accounts, one item each: neither can see, open, stream, tag or track the other's, and a
// rescan is the caller's own (scoped to their folder, its job hidden from the other).
func TestUsersSeeOnlyTheirOwnMedia(t *testing.T) {
	ctx := context.Background()
	repo := memstore.New(
		media.Media{ID: "mine", OwnerID: 1, Title: "Mine", Kind: media.KindVideo, RelPath: "a/movies/m.mp4"},
		media.Media{ID: "theirs", OwnerID: 2, Title: "Theirs", Kind: media.KindVideo, RelPath: "b/movies/t.mp4",
			Actors: []media.ActorTag{{Name: "Their Actor", Source: media.ActorFromFolder}}},
	)
	svc := &auth.Service{Store: memstore.NewAuth(), Cost: bcrypt.MinCost}
	for _, name := range []string{"alice", "bob"} { // ids 1 and 2
		if _, err := svc.CreateUser(ctx, name, "long enough pw"); err != nil {
			t.Fatal(err)
		}
	}
	reg := jobs.New(ctx)
	sc := &recordingScanner{}
	h := NewHandler(Deps{Media: repo, Progress: memstore.NewProgress(repo), Auth: svc, Library: sc, Jobs: reg,
		Files: emptyFiles(t), Cache: emptyFiles(t)})
	token := func(name string) string {
		rec := req(h, "POST", "/api/auth/login", `{"username":"`+name+`","password":"long enough pw"}`, "")
		if rec.Code != http.StatusOK {
			t.Fatalf("login %s = %d", name, rec.Code)
		}
		return decodeBody[loginResponse](t, rec).Token
	}
	alice := token("alice")
	bob := token("bob")

	list := decodeBody[listResponse](t, req(h, "GET", "/api/media", "", alice))
	if len(list.Items) != 1 || list.Items[0].ID != "mine" {
		t.Fatalf("alice lists %+v", list.Items)
	}
	for _, c := range []struct{ method, path, body string }{
		{"GET", "/api/media/theirs", ""},
		{"GET", "/api/media/theirs/stream", ""},
		{"GET", "/api/media/theirs/thumbnail", ""},
		{"POST", "/api/media/theirs/actors", `{"name":"x"}`},
		{"DELETE", "/api/media/theirs/actors/Their%20Actor", ""},
		{"PUT", "/api/media/theirs/progress", `{"positionMs":1,"durationMs":10,"clientTs":"2026-01-01T00:00:00Z"}`},
		{"GET", "/api/media/theirs/progress", ""},
	} {
		if rec := req(h, c.method, c.path, c.body, alice); rec.Code != http.StatusNotFound {
			t.Errorf("alice %s %s = %d, want 404", c.method, c.path, rec.Code)
		}
	}
	if actors := decodeBody[actorList](t, req(h, "GET", "/api/actors", "", alice)); len(actors.Items) != 0 {
		t.Fatalf("alice sees bob's actors: %+v", actors.Items)
	}
	if rec := req(h, "GET", "/api/media/theirs", "", bob); rec.Code != http.StatusOK {
		t.Fatalf("bob can't open his own item: %d", rec.Code)
	}

	rec := req(h, "POST", "/api/scan", "", bob)
	if rec.Code != http.StatusAccepted {
		t.Fatalf("scan = %d", rec.Code)
	}
	started := decodeBody[scanStarted](t, rec)
	reg.Wait()
	if len(sc.users) != 1 || sc.users[0] != 2 {
		t.Fatalf("scanned accounts %v, want [2]", sc.users)
	}
	if rec := req(h, "GET", "/api/jobs/"+started.JobID, "", alice); rec.Code != http.StatusNotFound {
		t.Fatalf("alice reads bob's scan job: %d", rec.Code)
	}
	if l := decodeBody[jobList](t, req(h, "GET", "/api/jobs", "", alice)); len(l.Items) != 0 {
		t.Fatalf("alice lists bob's jobs: %+v", l.Items)
	}
	if rec := req(h, "GET", "/api/jobs/"+started.JobID, "", bob); rec.Code != http.StatusOK {
		t.Fatalf("bob can't read his own job: %d", rec.Code)
	}
	_ = time.Second
}

// emptyFiles is a library root with nothing in it: the 404s above must come from ownership,
// before any file is opened.
func emptyFiles(t *testing.T) Files {
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { root.Close() })
	return root
}
