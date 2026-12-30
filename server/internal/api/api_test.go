package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func testHandler() http.Handler {
	return NewHandler(Deps{Media: memstore.New(
		media.Media{ID: "v1", Title: "Film", Kind: media.KindVideo, RelPath: "movies/x/film.mp4",
			Actors: []media.ActorTag{{Name: "Test Actor A", Source: media.ActorFromFolder}}},
		media.Media{ID: "c1", Title: "Comic", Kind: media.KindComic, RelPath: "comics/c"},
	)})
}

func do(t *testing.T, h http.Handler, method, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
	return rec
}

func decodeBody[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	return v
}

func TestRoutes(t *testing.T) {
	h := testHandler()
	cases := []struct {
		method, path string
		want         int
		code         string // envelope code, when an error is expected
	}{
		{"GET", "/health", 200, ""},
		{"GET", "/api/media", 200, ""},
		{"GET", "/api/media?kind=video", 200, ""},
		{"GET", "/api/media?kind=junk", 400, "validation"},
		{"GET", "/api/media/v1", 200, ""},
		{"GET", "/api/media?actor=Test%20Actor%20A&kind=video", 200, ""},
		{"GET", "/api/media?actor=Nobody", 200, ""},
		{"GET", "/api/media?actor=", 400, "validation"},
		{"GET", "/api/media/nope", 404, "not_found"},
		{"POST", "/api/media", 405, ""},
	}
	for _, c := range cases {
		rec := do(t, h, c.method, c.path)
		if rec.Code != c.want {
			t.Errorf("%s %s = %d; want %d", c.method, c.path, rec.Code, c.want)
		}
		if rec.Header().Get("X-Request-ID") == "" {
			t.Errorf("%s %s: no X-Request-ID", c.method, c.path)
		}
		if c.code != "" {
			env := decodeBody[envelope](t, rec)
			if env.Error.Code != c.code || env.Error.Message == "" {
				t.Errorf("%s %s envelope = %+v; want code %q", c.method, c.path, env, c.code)
			}
		}
	}
}

func TestKindFilterAndPathHidden(t *testing.T) {
	rec := do(t, testHandler(), "GET", "/api/media?kind=comic")
	items := decodeBody[struct {
		Items []map[string]any `json:"items"`
	}](t, rec).Items
	if len(items) != 1 || items[0]["id"] != "c1" {
		t.Fatalf("items = %v", items)
	}
	if _, ok := items[0]["relPath"]; ok {
		t.Fatal("relPath leaked to the client")
	}
}

func TestEmptyListIsArrayNotNull(t *testing.T) {
	rec := do(t, NewHandler(Deps{Media: memstore.New()}), "GET", "/api/media")
	if got := rec.Body.String(); got != "{\"items\":[],\"total\":0}\n" {
		t.Fatalf("body = %q", got)
	}
}

func TestRecoverReturnsEnvelope(t *testing.T) {
	h := Chain(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("boom") }), RequestID, Logging, Recover)
	rec := do(t, h, "GET", "/")
	if rec.Code != 500 || decodeBody[envelope](t, rec).Error.Code != "internal" {
		t.Fatalf("got %d %s", rec.Code, rec.Body.String())
	}
}
