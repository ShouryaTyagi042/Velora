package api

import (
	"image"
	"image/color"
	"image/png"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func writePNG(t *testing.T, p string) {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 4, 6))
	img.Set(1, 1, color.RGBA{R: 255, A: 255})
	f, err := os.Create(p)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, img); err != nil {
		t.Fatal(err)
	}
}

func TestComicPages(t *testing.T) {
	dir := t.TempDir()
	comicDir := filepath.Join(dir, "comics", "C")
	if err := os.MkdirAll(comicDir, 0o755); err != nil {
		t.Fatal(err)
	}
	writePNG(t, filepath.Join(comicDir, "page-1.png"))
	writePNG(t, filepath.Join(comicDir, "page-2.png"))
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()

	mod := time.UnixMilli(1_700_000_000_123).UTC()
	c := media.Media{ID: "c", Kind: media.KindComic, RelPath: "comics/C", ModTime: mod,
		Comic: &media.ComicMeta{PageCount: 3, Pages: []string{"page-1.png", "page-2.png", "page-3.png"}}}
	h := NewHandler(Deps{Media: memstore.New(c, media.Media{ID: "v", Kind: media.KindVideo}), Files: root})

	get := func(path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
		return rec
	}

	rec := get("/api/media/c/pages")
	if body := decodeBody[pagesResponse](t, rec); body.PageCount != 3 || body.Version != "1700000000123" {
		t.Fatalf("pages = %+v", body)
	}
	for path, want := range map[string]int{
		"/api/media/c/pages/1":   200,
		"/api/media/c/pages/2":   200,
		"/api/media/c/pages/3":   404, // listed by the scan but gone from disk
		"/api/media/c/pages/0":   404,
		"/api/media/c/pages/4":   404,
		"/api/media/c/pages/abc": 400,
		"/api/media/v/pages":     404,
		"/api/media/v/pages/1":   404,
		"/api/media/nope/pages":  404,
	} {
		if got := get(path).Code; got != want {
			t.Errorf("%s = %d; want %d", path, got, want)
		}
	}

	rec = get("/api/media/c/pages/1?v=1700000000123")
	if rec.Header().Get("Content-Type") != "image/png" || rec.Header().Get("Cache-Control") != "private, max-age=31536000, immutable" {
		t.Errorf("versioned headers = %v", rec.Header())
	}
	if cc := get("/api/media/c/pages/1?v=old").Header().Get("Cache-Control"); cc != "private, no-cache" {
		t.Errorf("stale version cache-control = %q", cc)
	}
}
