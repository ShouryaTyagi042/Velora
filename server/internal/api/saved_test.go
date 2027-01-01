package api

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func TestSavedTagsAndPortraits(t *testing.T) {
	who := []media.ActorTag{{Name: "A", Source: media.ActorFromFolder}}
	h := NewHandler(Deps{Media: memstore.New(
		media.Media{ID: "v", Kind: media.KindVideo, Title: "V", Actors: who, Video: &media.VideoMeta{HasThumbnail: true}},
		media.Media{ID: "w", Kind: media.KindVideo, Title: "W", Actors: who},
		media.Media{ID: "c", Kind: media.KindComic, Title: "C"},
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
	for _, c := range []struct {
		method, path, body string
		want               int
	}{
		{"PUT", "/api/media/v/favorite", "", 204},
		{"PUT", "/api/media/v/favorite", "", 204},
		{"PUT", "/api/media/c/watch-later", "", 204},
		{"PUT", "/api/media/nope/favorite", "", 404},
		{"DELETE", "/api/media/w/favorite", "", 204},
		{"GET", "/api/media?list=favorites&sort=saved", "", 200},
		{"GET", "/api/media?kind=video,anime", "", 200},
		{"GET", "/api/actors?kind=anime", "", 200},
		{"GET", "/api/actors?kind=nope", "", 400},
		{"GET", "/api/media?list=nope", "", 400},
		{"GET", "/api/media?sort=saved", "", 400},
		{"GET", "/api/media?tag=", "", 400},
		{"POST", "/api/media/c/tags", `{"name":"  Road trip "}`, 200},
		{"POST", "/api/media/c/tags", `{"name":" "}`, 400},
		{"POST", "/api/media/c/tags", `{"name":"` + strings.Repeat("x", media.MaxTagName+1) + `"}`, 400},
		{"DELETE", "/api/media/v/tags/Road%20trip", "", 404},
		{"PUT", "/api/tags/Road%20trip/cover", `{"mediaId":"c"}`, 400},
		{"PUT", "/api/tags/Road%20trip/cover", `{"mediaId":"v"}`, 404},
		{"PUT", "/api/tags/Road%20trip/cover", `{}`, 400},
		{"DELETE", "/api/tags/Road%20trip/cover", "", 204},
		{"DELETE", "/api/tags/Nope/cover", "", 404},
		{"PUT", "/api/actors/A/portrait", `{"mediaId":"v"}`, 204},
		{"PUT", "/api/actors/A/portrait", `{"mediaId":"v","keepPicture":true}`, 204},
		{"PUT", "/api/actors/A/portrait", `{"mediaId":"w"}`, 409},
		{"PUT", "/api/actors/A/portrait", `{}`, 400},
		{"DELETE", "/api/actors/A/portrait", "", 204},
		{"DELETE", "/api/actors/Nobody/portrait", "", 404},
	} {
		if rec := send(c.method, c.path, c.body); rec.Code != c.want {
			t.Errorf("%s %s %s = %d %s; want %d", c.method, c.path, c.body, rec.Code, rec.Body.String(), c.want)
		}
	}
	l := decodeBody[listResponse](t, send("GET", "/api/media?list=favorites", ""))
	if len(l.Items) != 1 || l.Items[0].ID != "v" || !l.Items[0].Favorite {
		t.Errorf("favorites = %+v", l.Items)
	}
	tags := decodeBody[tagList](t, send("GET", "/api/tags", ""))
	if len(tags.Items) != 1 || tags.Items[0].Name != "Road trip" || tags.Items[0].Count != 1 {
		t.Errorf("tags = %+v", tags.Items)
	}
	if rec := send("DELETE", "/api/media/c/tags/road%20trip", ""); rec.Code != 204 {
		t.Errorf("remove tag = %d", rec.Code)
	}
}
