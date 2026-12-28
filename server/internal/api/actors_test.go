package api

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func TestActorEndpoints(t *testing.T) {
	h := NewHandler(Deps{Media: memstore.New(
		media.Media{ID: "v", Title: "V", Kind: media.KindVideo, Actors: []media.ActorTag{{Name: "Folder F", Source: media.ActorFromFolder}}},
		media.Media{ID: "c", Title: "C", Kind: media.KindComic},
	)})
	send := func(method, path, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}
	cases := []struct {
		method, path, body string
		want               int
		code               string
	}{
		{"POST", "/api/media/v/actors", `{"name":" Manual M "}`, 200, ""},
		{"POST", "/api/media/v/actors", `{"name":"Manual M"}`, 200, ""}, // idempotent
		{"POST", "/api/media/v/actors", `{"name":"  "}`, 400, "validation"},
		{"POST", "/api/media/v/actors", `{"name":"` + strings.Repeat("é", 101) + `"}`, 400, "validation"},
		{"POST", "/api/media/v/actors", `{"name":"x","extra":1}`, 400, "validation"},
		{"POST", "/api/media/v/actors", `{"name":"x"}{"name":"y"}`, 400, "validation"},
		{"POST", "/api/media/v/actors", ``, 400, "validation"},
		{"POST", "/api/media/c/actors", `{"name":"x"}`, 400, "validation"},
		{"POST", "/api/media/nope/actors", `{"name":"x"}`, 404, "not_found"},
		{"GET", "/api/actors", ``, 200, ""},
		{"DELETE", "/api/media/v/actors/Manual%20M", ``, 204, ""},
		{"DELETE", "/api/media/v/actors/Folder%20F", ``, 409, "conflict"},
		{"DELETE", "/api/media/v/actors/Manual%20M", ``, 404, "not_found"},
		{"DELETE", "/api/media/nope/actors/x", ``, 404, "not_found"},
	}
	for _, c := range cases {
		rec := send(c.method, c.path, c.body)
		if rec.Code != c.want {
			t.Errorf("%s %s %s = %d %s; want %d", c.method, c.path, c.body, rec.Code, rec.Body.String(), c.want)
			continue
		}
		if c.code != "" {
			if env := decodeBody[envelope](t, rec); env.Error.Code != c.code {
				t.Errorf("%s %s: code %q; want %q", c.method, c.path, env.Error.Code, c.code)
			}
		}
	}

	rec := send("POST", "/api/media/v/actors", `{"name":"Manual M"}`)
	m := decodeBody[media.Media](t, rec)
	if len(m.Actors) != 2 || m.Actors[1] != (media.ActorTag{Name: "Manual M", Source: media.ActorManual}) {
		t.Fatalf("actors = %+v", m.Actors)
	}
	list := decodeBody[map[string][]media.ActorCount](t, send("GET", "/api/actors", ""))
	if len(list["items"]) != 2 {
		t.Fatalf("actors list = %+v", list)
	}
}
