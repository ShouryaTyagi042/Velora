package api

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

const fileSize = 1000

func streamHandler(t *testing.T) http.Handler {
	t.Helper()
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "movies", "A"), 0o755); err != nil {
		t.Fatal(err)
	}
	data := make([]byte, fileSize)
	for i := range data {
		data[i] = byte(i % 251)
	}
	if err := os.WriteFile(filepath.Join(dir, "movies", "A", "f.mp4"), data, 0o644); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { root.Close() })
	repo := memstore.New(
		media.Media{ID: "v", Kind: media.KindVideo, RelPath: "movies/A/f.mp4", MimeType: "video/mp4"},
		media.Media{ID: "gone", Kind: media.KindVideo, RelPath: "movies/A/missing.mp4", MimeType: "video/mp4"},
		media.Media{ID: "escape", Kind: media.KindVideo, RelPath: "../etc/passwd", MimeType: "video/mp4"},
		media.Media{ID: "c", Kind: media.KindComic, RelPath: "comics/x"},
	)
	return NewHandler(Deps{Media: repo, Files: root})
}

func TestStreamRangeMatrix(t *testing.T) {
	h := streamHandler(t)
	cases := []struct {
		name, method, rng string
		header            map[string]string
		status            int
		contentRange      string
		bodyLen           int
	}{
		{name: "no range", method: "GET", status: 200, bodyLen: fileSize},
		{name: "normal", method: "GET", rng: "bytes=0-99", status: 206, contentRange: "bytes 0-99/1000", bodyLen: 100},
		{name: "open-ended", method: "GET", rng: "bytes=900-", status: 206, contentRange: "bytes 900-999/1000", bodyLen: 100},
		{name: "suffix", method: "GET", rng: "bytes=-10", status: 206, contentRange: "bytes 990-999/1000", bodyLen: 10},
		{name: "end clamped", method: "GET", rng: "bytes=990-5000", status: 206, contentRange: "bytes 990-999/1000", bodyLen: 10},
		{name: "past end", method: "GET", rng: "bytes=5000-", status: 416, contentRange: "bytes */1000"},
		{name: "garbage", method: "GET", rng: "bytes=abc", status: 416},
		{name: "head", method: "HEAD", status: 200, bodyLen: 0},
		{name: "not modified", method: "GET", header: map[string]string{"If-Modified-Since": time.Now().Add(time.Hour).UTC().Format(http.TimeFormat)}, status: 304},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			req := httptest.NewRequest(c.method, "/api/media/v/stream", nil)
			if c.rng != "" {
				req.Header.Set("Range", c.rng)
			}
			for k, v := range c.header {
				req.Header.Set(k, v)
			}
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			if rec.Code != c.status {
				t.Fatalf("status = %d; want %d", rec.Code, c.status)
			}
			if c.contentRange != "" && rec.Header().Get("Content-Range") != c.contentRange {
				t.Errorf("Content-Range = %q; want %q", rec.Header().Get("Content-Range"), c.contentRange)
			}
			if c.status < 300 {
				if rec.Body.Len() != c.bodyLen {
					t.Errorf("body = %d bytes; want %d", rec.Body.Len(), c.bodyLen)
				}
				if rec.Header().Get("Accept-Ranges") != "bytes" || rec.Header().Get("Content-Type") != "video/mp4" {
					t.Errorf("headers = %v", rec.Header())
				}
			}
		})
	}
}

func TestStreamErrors(t *testing.T) {
	h := streamHandler(t)
	for path, want := range map[string]int{
		"/api/media/nope/stream":   404,
		"/api/media/gone/stream":   404,
		"/api/media/escape/stream": 500, // os.Root refuses the escape; never a 200
		"/api/media/c/stream":      400,
	} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
		if rec.Code != want {
			t.Errorf("%s = %d; want %d", path, rec.Code, want)
		}
	}
}
