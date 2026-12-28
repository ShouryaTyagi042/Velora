package api

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func TestThumbnail(t *testing.T) {
	cacheDir := t.TempDir()
	os.MkdirAll(filepath.Join(cacheDir, "thumbs"), 0o755)
	os.WriteFile(filepath.Join(cacheDir, "thumbs", "a.jpg"), []byte("\xff\xd8jpeg"), 0o644)
	cache, _ := os.OpenRoot(cacheDir)
	defer cache.Close()
	lib, _ := os.OpenRoot(t.TempDir())
	defer lib.Close()

	mod := time.UnixMilli(42).UTC()
	h := NewHandler(Deps{Files: lib, Cache: cache, Media: memstore.New(
		media.Media{ID: "ready", Kind: media.KindVideo, ModTime: mod, Video: &media.VideoMeta{ThumbPath: "thumbs/a.jpg", HasThumbnail: true}},
		media.Media{ID: "pending", Kind: media.KindVideo},
		media.Media{ID: "cleared", Kind: media.KindVideo, Video: &media.VideoMeta{ThumbPath: "thumbs/gone.jpg"}},
	)})
	get := func(p string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", p, nil))
		return rec
	}
	rec := get("/api/media/ready/thumbnail?v=42")
	if rec.Code != 200 || rec.Header().Get("Content-Type") != "image/jpeg" || rec.Header().Get("Cache-Control") != "private, max-age=31536000, immutable" {
		t.Fatalf("ready = %d %v", rec.Code, rec.Header())
	}
	for _, id := range []string{"pending", "cleared"} {
		if rec := get("/api/media/" + id + "/thumbnail"); rec.Code != 202 || rec.Header().Get("Retry-After") == "" {
			t.Errorf("%s = %d %v", id, rec.Code, rec.Header())
		}
	}
	if rec := get("/api/media/nope/thumbnail"); rec.Code != 404 {
		t.Errorf("unknown = %d", rec.Code)
	}
}

func TestPreview(t *testing.T) {
	cacheDir := t.TempDir()
	os.MkdirAll(filepath.Join(cacheDir, "previews"), 0o755)
	os.WriteFile(filepath.Join(cacheDir, "previews", "a.mp4"), []byte("mp4 bytes"), 0o644)
	cache, _ := os.OpenRoot(cacheDir)
	defer cache.Close()
	lib, _ := os.OpenRoot(t.TempDir())
	defer lib.Close()
	h := NewHandler(Deps{Files: lib, Cache: cache, Media: memstore.New(
		media.Media{ID: "ready", Kind: media.KindVideo, ModTime: time.UnixMilli(7), Video: &media.VideoMeta{PreviewPath: "previews/a.mp4", HasPreview: true}},
		media.Media{ID: "pending", Kind: media.KindVideo, Video: &media.VideoMeta{}},
		media.Media{ID: "comic", Kind: media.KindComic},
	)})
	for id, want := range map[string]int{"ready": 200, "pending": 404, "comic": 404, "nope": 404} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/media/"+id+"/preview?v=7", nil))
		if rec.Code != want {
			t.Errorf("%s = %d; want %d", id, rec.Code, want)
		}
		if want == 200 && (rec.Header().Get("Content-Type") != "video/mp4" || rec.Header().Get("Accept-Ranges") != "bytes") {
			t.Errorf("headers = %v", rec.Header())
		}
	}
}
