package api

import (
	"context"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
	"github.com/ShouryaTyagi042/Velora/server/internal/shorts"
)

type fakeShorts struct {
	items  []shorts.FeedItem
	actors []shorts.ActorClip
}

func (f fakeShorts) ShortsFeed(_ context.Context, _ int64, _ media.Kind, _ string, after *shorts.FeedCursor, limit int) ([]shorts.FeedItem, error) {
	start := 0
	if after != nil {
		for i, it := range f.items {
			if it.MediaID == after.ID {
				start = i + 1
			}
		}
	}
	end := min(start+limit, len(f.items))
	return f.items[start:end], nil
}

func (f fakeShorts) ActorClips(context.Context, int64, bool, int) ([]shorts.ActorClip, error) {
	return f.actors, nil
}

func (f fakeShorts) ShortClip(context.Context, int64, string, int) (string, string, error) {
	return "", "", media.ErrNotFound
}

func TestShortsFeedEndpoint(t *testing.T) {
	cache, _ := os.OpenRoot(t.TempDir())
	defer cache.Close()
	store := fakeShorts{items: []shorts.FeedItem{
		{MediaID: "1", Kind: "video", Title: "V", Version: "9", Key: "a", Clips: []shorts.Clip{{N: 0, StartMs: 5, DurationMs: 30_000}, {N: 1, StartMs: 50, DurationMs: 30_000}}},
		{MediaID: "2", Kind: "comic", Title: "C", Version: "8", Key: "b", PageCount: 40},
		{MediaID: "3", Kind: "video", Title: "W", Version: "7", Key: "c", Clips: []shorts.Clip{{N: 0, StartMs: 0, DurationMs: 20_000}}},
	}}
	h := NewHandler(Deps{Media: memstore.New(), Cache: cache, Shorts: store})
	get := func(p string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", p, nil))
		return rec
	}
	first := decodeBody[shortsResponse](t, get("/api/shorts?seed=s1&limit=2"))
	if first.Seed != "s1" || len(first.Items) != 2 || first.NextCursor == "" {
		t.Fatalf("first page = %+v", first)
	}
	v, c := first.Items[0], first.Items[1]
	if !strings.HasPrefix(v.ClipURL, "/api/shorts/1/") || !strings.HasSuffix(v.ClipURL, ".mp4?v=9") || v.DurationMs != 30_000 {
		t.Errorf("video item = %+v", v)
	}
	if want := []clipRef{{"/api/shorts/1/0.mp4?v=9", 5, 30_000}, {"/api/shorts/1/1.mp4?v=9", 50, 30_000}}; !slices.Equal(v.Clips, want) {
		t.Errorf("clips = %v, want %v", v.Clips, want)
	}
	if c.PageCount != 15 || c.StartPage != 2 || len(c.PageURLs) != 15 || len(c.Pages) != 15 || !strings.Contains(c.PageURLs[0], "/api/media/2/pages/") {
		t.Errorf("comic item = %+v", c)
	}
	second := decodeBody[shortsResponse](t, get("/api/shorts?seed=s1&limit=2&cursor="+first.NextCursor))
	if len(second.Items) != 1 || second.Items[0].MediaID != "3" || second.NextCursor != "" {
		t.Fatalf("second page = %+v", second)
	}
	if s := decodeBody[shortsResponse](t, get("/api/shorts")); len(s.Seed) != 16 {
		t.Errorf("no seed given: got %q", s.Seed)
	}
	for _, bad := range []string{"cursor=!!", "cursor=e30", "limit=0", "limit=99", "seed=" + strings.Repeat("x", 65)} {
		if rec := get("/api/shorts?" + bad); rec.Code != 400 {
			t.Errorf("%s = %d", bad, rec.Code)
		}
	}
	if rec := get("/api/shorts/1/0.mp4"); rec.Code != 404 {
		t.Errorf("missing clip = %d", rec.Code)
	}
	if rec := get("/api/shorts/1/x.mp4"); rec.Code != 404 {
		t.Errorf("junk clip name = %d", rec.Code)
	}
}

func TestActorClipsEndpoint(t *testing.T) {
	cache, _ := os.OpenRoot(t.TempDir())
	defer cache.Close()
	get := func(store fakeShorts) string {
		rec := httptest.NewRecorder()
		NewHandler(Deps{Media: memstore.New(), Cache: cache, Shorts: store}).
			ServeHTTP(rec, httptest.NewRequest("GET", "/api/shorts/actors", nil))
		if rec.Code != 200 || rec.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatalf("status %d, headers %v", rec.Code, rec.Header())
		}
		return strings.TrimSpace(rec.Body.String())
	}
	got := get(fakeShorts{actors: []shorts.ActorClip{
		{Name: "A", MediaID: "1", Version: "9", N: 1}, {Name: "A", MediaID: "2", Version: "8", N: 0}, {Name: "B", MediaID: "1", Version: "9", N: 1},
	}})
	want := `{"items":[{"name":"A","clipUrls":["/api/shorts/1/1.mp4?v=9","/api/shorts/2/0.mp4?v=8"]},{"name":"B","clipUrls":["/api/shorts/1/1.mp4?v=9"]}]}`
	if got != want {
		t.Errorf("got %s\nwant %s", got, want)
	}
	if got := get(fakeShorts{}); got != `{"items":[]}` {
		t.Errorf("nobody has clips: %s", got)
	}
}
