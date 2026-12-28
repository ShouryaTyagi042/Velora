package api

import (
	"encoding/json"
	"net/http/httptest"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func TestRoutes(t *testing.T) {
	h := NewHandler(memstore.New(media.Media{ID: "m1", Title: "Film", Kind: media.KindVideo, RelPath: "movies/x/film.mp4"}))

	cases := []struct {
		method, path string
		want         int
	}{
		{"GET", "/health", 200},
		{"GET", "/api/media", 200},
		{"GET", "/api/media/m1", 200},
		{"GET", "/api/media/nope", 404},
		{"POST", "/api/media", 405},
	}
	for _, c := range cases {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(c.method, c.path, nil))
		if rec.Code != c.want {
			t.Errorf("%s %s = %d; want %d", c.method, c.path, rec.Code, c.want)
		}
	}
}

func TestListShapeHidesPath(t *testing.T) {
	h := NewHandler(memstore.New(media.Media{ID: "m1", Title: "Film", Kind: media.KindVideo, RelPath: "movies/x/film.mp4"}))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/media", nil))

	var body map[string][]map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	items := body["items"]
	if len(items) != 1 || items[0]["id"] != "m1" {
		t.Fatalf("items = %v", items)
	}
	if _, ok := items[0]["relPath"]; ok {
		t.Fatal("relPath leaked to the client")
	}
}

func TestEmptyListIsArrayNotNull(t *testing.T) {
	rec := httptest.NewRecorder()
	NewHandler(memstore.New()).ServeHTTP(rec, httptest.NewRequest("GET", "/api/media", nil))
	if got := rec.Body.String(); got != "{\"items\":[]}\n" {
		t.Fatalf("body = %q", got)
	}
}
