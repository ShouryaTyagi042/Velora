package api

import (
	"context"
	"errors"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

type fakeFramer struct {
	dir string
	end time.Duration // no pictures after it
	at  []time.Duration
}

func (f *fakeFramer) Frame(_ context.Context, relPath, cachePath string, at time.Duration) error {
	f.at = append(f.at, at)
	if at > f.end {
		return errors.New("no output")
	}
	return os.WriteFile(filepath.Join(f.dir, cachePath), []byte("frame of "+relPath), 0o644)
}

func TestFaces(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "faces"), 0o755); err != nil {
		t.Fatal(err)
	}
	cache, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer cache.Close()
	framer := &fakeFramer{dir: dir, end: 9500 * time.Millisecond}
	h := NewHandler(Deps{Cache: cache, Frames: framer, Media: memstore.New(
		media.Media{ID: "v", Kind: media.KindVideo, Title: "V", RelPath: "movies/v.mp4",
			Actors: []media.ActorTag{{Name: "A B", Source: media.ActorFromFolder}},
			Video:  &media.VideoMeta{DurationMs: 10000, FPS: 25}},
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
	const face = "/api/actors/A%20B/face"
	for _, c := range []struct {
		method, path, body string
		want               int
	}{
		{"GET", face, "", 404},
		{"PUT", face, `{"mediaId":"v"}`, 400},
		{"PUT", face, `{"mediaId":"v","positionMs":-1}`, 400},
		{"PUT", face, `{"mediaId":"nope","positionMs":1}`, 404},
		{"PUT", face, `{"mediaId":"c","positionMs":1}`, 400},
		{"PUT", "/api/actors/Nobody/face", `{"mediaId":"v","positionMs":1}`, 404},
		{"PUT", face, `{"mediaId":"v","positionMs":99999}`, 204}, // past the end: the last picture there is
		{"PUT", face, `{"mediaId":"v","positionMs":2000}`, 204},
	} {
		if rec := send(c.method, c.path, c.body); rec.Code != c.want {
			t.Errorf("%s %s %s = %d %s; want %d", c.method, c.path, c.body, rec.Code, rec.Body, c.want)
		}
	}
	if got := framer.at[len(framer.at)-1]; got != 1961*time.Millisecond {
		t.Errorf("asked for the frame at %v; want one frame before 2s", got)
	}
	l := decodeBody[actorList](t, send("GET", "/api/actors", ""))
	if l.Items[0].FaceVersion != "v-2000" {
		t.Errorf("actors = %+v", l.Items)
	}
	files, _ := filepath.Glob(filepath.Join(dir, "faces", "*"))
	for _, f := range files {
		os.Remove(f)
	}
	if rec := send("GET", face+"?v=v-2000", ""); rec.Code != 200 || rec.Body.String() != "frame of movies/v.mp4" ||
		!strings.Contains(rec.Header().Get("Cache-Control"), "immutable") {
		t.Errorf("after the cache was cleared: %d %s %v", rec.Code, rec.Body, rec.Header())
	}
	if rec := send("DELETE", face, ""); rec.Code != 204 {
		t.Errorf("clear = %d", rec.Code)
	}
	if rec := send("GET", face, ""); rec.Code != 404 {
		t.Errorf("cleared, still %d", rec.Code)
	}
}
