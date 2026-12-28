package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func progressHandler(t *testing.T) http.Handler {
	t.Helper()
	repo := memstore.New(
		media.Media{ID: "v", Title: "V", Kind: media.KindVideo},
		media.Media{ID: "c", Title: "C", Kind: media.KindComic, Comic: &media.ComicMeta{PageCount: 24}},
	)
	return NewHandler(Deps{Media: repo, Progress: memstore.NewProgress(repo)})
}

func send(h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestProgressPutGetAndStale(t *testing.T) {
	h := progressHandler(t)
	t1 := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339Nano)
	t0 := time.Now().Add(-2 * time.Hour).UTC().Format(time.RFC3339Nano)

	if rec := send(h, "GET", "/api/media/v/progress", ""); rec.Code != 404 {
		t.Fatalf("never started = %d", rec.Code)
	}
	rec := send(h, "PUT", "/api/media/v/progress", `{"positionMs":600000,"durationMs":5400000,"clientTs":"`+t1+`"}`)
	if rec.Code != 200 {
		t.Fatalf("put = %d %s", rec.Code, rec.Body)
	}
	if p := decodeBody[media.Progress](t, rec); p.PositionMs != 600000 || p.Completed {
		t.Fatalf("put body = %+v", p)
	}
	// Same request again: idempotent.
	if rec := send(h, "PUT", "/api/media/v/progress", `{"positionMs":600000,"durationMs":5400000,"clientTs":"`+t1+`"}`); rec.Code != 200 {
		t.Fatalf("replay = %d", rec.Code)
	}
	// An older observation arriving late is accepted and ignored.
	rec = send(h, "PUT", "/api/media/v/progress", `{"positionMs":10,"durationMs":5400000,"clientTs":"`+t0+`"}`)
	if p := decodeBody[media.Progress](t, rec); rec.Code != 200 || p.PositionMs != 600000 {
		t.Fatalf("stale write changed the row: %d %+v", rec.Code, p)
	}
	if p := decodeBody[media.Media](t, send(h, "GET", "/api/media/v", "")); p.Progress == nil || p.Progress.PositionMs != 600000 {
		t.Fatalf("media.progress = %+v", p.Progress)
	}

	send(h, "PUT", "/api/media/c/progress", `{"page":5,"pageCount":24,"clientTs":"`+t1+`"}`)
	cont := decodeBody[continueResponse](t, send(h, "GET", "/api/continue", ""))
	if len(cont.Watching) != 1 || len(cont.Reading) != 1 || cont.Reading[0].Progress.Page != 5 {
		t.Fatalf("continue = %+v", cont)
	}

	// Finishing removes it from Continue.
	send(h, "PUT", "/api/media/v/progress", `{"positionMs":5390000,"durationMs":5400000,"clientTs":"`+time.Now().UTC().Format(time.RFC3339Nano)+`"}`)
	cont = decodeBody[continueResponse](t, send(h, "GET", "/api/continue", ""))
	if len(cont.Watching) != 0 {
		t.Fatalf("completed still in continue: %+v", cont.Watching)
	}
}

func TestProgressValidation(t *testing.T) {
	h := progressHandler(t)
	ts := `"clientTs":"2026-01-01T00:00:00Z"`
	for body, path := range map[string]string{
		`{"positionMs":1,"durationMs":100}`:                  "/api/media/v/progress", // no clientTs
		`{"positionMs":200000,"durationMs":100,` + ts + `}`:  "/api/media/v/progress", // past the end
		`{"positionMs":-1,"durationMs":100,` + ts + `}`:      "/api/media/v/progress",
		`{"page":3,"pageCount":24,` + ts + `}`:               "/api/media/v/progress", // comic fields on a video
		`{"page":25,"pageCount":24,` + ts + `}`:              "/api/media/c/progress",
		`{"page":0,"pageCount":24,` + ts + `}`:               "/api/media/c/progress",
		`{"positionMs":1,"durationMs":100,` + ts + `,"x":1}`: "/api/media/v/progress",
	} {
		if rec := send(h, "PUT", path, body); rec.Code != 400 {
			t.Errorf("%s %s = %d", path, body, rec.Code)
		}
	}
	if rec := send(h, "PUT", "/api/media/nope/progress", `{"page":1,"pageCount":1,`+ts+`}`); rec.Code != 404 {
		t.Errorf("unknown = %d", rec.Code)
	}
}
