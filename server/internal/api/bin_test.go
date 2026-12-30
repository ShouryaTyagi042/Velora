package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

type fakeDeleter struct{ repo *memstore.Store }

func (f fakeDeleter) Delete(ctx context.Context, owner int64, id string) error {
	if id == "stuck" {
		return library.ErrReadOnly
	}
	_, err := f.repo.Purge(ctx, owner, id, func(string) error { return nil })
	return err
}

func TestBinAndStoryboard(t *testing.T) {
	dir := t.TempDir()
	for _, p := range []string{"thumbs/a.jpg", "storyboards/a.jpg"} {
		os.MkdirAll(filepath.Join(dir, filepath.Dir(p)), 0o755)
		os.WriteFile(filepath.Join(dir, p), []byte("\xff\xd8jpeg"), 0o644)
	}
	cache, _ := os.OpenRoot(dir)
	defer cache.Close()
	repo := memstore.New(
		media.Media{ID: "a", Title: "A", Kind: media.KindVideo, ModTime: time.UnixMilli(7), Video: &media.VideoMeta{
			ThumbPath: "thumbs/a.jpg", HasThumbnail: true, StoryboardPath: "storyboards/a.jpg",
			Storyboard: &media.Storyboard{IntervalMs: 1000, Count: 4, Columns: 4, Rows: 1, TileWidth: 320, TileHeight: 180}}},
		media.Media{ID: "stuck", Title: "S", Kind: media.KindVideo, Video: &media.VideoMeta{}},
		media.Media{ID: "comic", Title: "C", Kind: media.KindComic},
	)
	h := NewHandler(Deps{Files: emptyFiles(t), Cache: cache, Media: repo, Bin: fakeDeleter{repo}})
	do := func(method, path, body string, want int) *httptest.ResponseRecorder {
		t.Helper()
		rec := req(h, method, path, body, "")
		if rec.Code != want {
			t.Fatalf("%s %s = %d %s; want %d", method, path, rec.Code, rec.Body, want)
		}
		return rec
	}
	if rec := do("GET", "/api/media/a/storyboard?v=7", "", 200); rec.Header().Get("Content-Type") != "image/jpeg" ||
		!strings.Contains(rec.Header().Get("Cache-Control"), "immutable") {
		t.Fatalf("storyboard headers = %v", rec.Header())
	}
	do("GET", "/api/media/stuck/storyboard", "", 404)
	do("GET", "/api/media/comic/storyboard", "", 404)
	if body := do("GET", "/api/media/a", "", 200).Body.String(); !strings.Contains(body, `"storyboard":{"intervalMs":1000,"count":4`) {
		t.Fatalf("media = %s", body)
	}

	do("POST", "/api/media/comic/bin", "", http.StatusBadRequest)
	do("POST", "/api/media/nope/bin", "", 404)
	do("POST", "/api/bin/delete", `{"ids":["a"]}`, 200) // not binned: reported as failed, below
	do("GET", "/api/media/a", "", 200)
	do("GET", "/api/bin/a/thumbnail", "", 404)

	do("POST", "/api/media/a/bin", "", 204)
	do("POST", "/api/media/stuck/bin", "", 204)
	for _, p := range []string{"", "/stream", "/thumbnail", "/storyboard"} {
		do("GET", "/api/media/a"+p, "", 404)
	}
	do("GET", "/api/bin/a/thumbnail", "", 200)
	if l := decodeBody[listResponse](t, do("GET", "/api/bin", "", 200)); len(l.Items) != 2 || l.Items[0].BinnedAt == nil {
		t.Fatalf("bin = %+v", l.Items)
	}
	do("POST", "/api/bin/a/restore", "", 204)
	do("GET", "/api/media/a", "", 200)

	do("POST", "/api/media/a/bin", "", 204)
	do("POST", "/api/bin/delete", `{"ids":[]}`, 400)
	res := decodeBody[binDeleteResponse](t, do("POST", "/api/bin/delete", `{"ids":["stuck","a","nope"]}`, 200))
	if len(res.Deleted) != 1 || res.Deleted[0] != "a" || len(res.Failed) != 2 || !strings.Contains(res.Failed[0].Message, "write access") {
		t.Fatalf("delete = %+v", res)
	}
}
