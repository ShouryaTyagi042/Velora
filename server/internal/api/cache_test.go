package api

import (
	"fmt"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
)

func TestListETagAndPagination(t *testing.T) {
	var items []media.Media
	for i := range 5 {
		items = append(items, media.Media{ID: fmt.Sprint(i), Title: fmt.Sprintf("T%d", i), Kind: media.KindVideo, AddedAt: time.Unix(int64(i), 0)})
	}
	h := NewHandler(Deps{Media: memstore.New(items...)})
	get := func(path, inm string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", path, nil)
		if inm != "" {
			r.Header.Set("If-None-Match", inm)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r)
		return rec
	}

	first := get("/api/media?limit=2", "")
	etag := first.Header().Get("ETag")
	if etag == "" || first.Header().Get("Cache-Control") != "private, no-cache" {
		t.Fatalf("headers = %v", first.Header())
	}
	if rec := get("/api/media?limit=2", etag); rec.Code != 304 || rec.Body.Len() != 0 {
		t.Fatalf("revalidation = %d, %d bytes", rec.Code, rec.Body.Len())
	}

	var titles []string
	path := "/api/media?limit=2"
	for range 5 {
		page := decodeBody[listResponse](t, get(path, ""))
		for _, m := range page.Items {
			titles = append(titles, m.Title)
		}
		if page.NextCursor == "" {
			break
		}
		path = "/api/media?limit=2&after=" + page.NextCursor
	}
	if fmt.Sprint(titles) != "[T0 T1 T2 T3 T4]" {
		t.Fatalf("paged titles = %v", titles)
	}
	recent := decodeBody[listResponse](t, get("/api/media?sort=recent&limit=1", ""))
	if recent.Items[0].Title != "T4" || recent.NextCursor == "" {
		t.Fatalf("recent = %+v", recent)
	}
	if recent.Total == nil || *recent.Total != 5 {
		t.Fatalf("total on the first page = %v; want 5 (of all pages)", recent.Total)
	}
	if second := decodeBody[listResponse](t, get("/api/media?sort=recent&limit=1&after="+recent.NextCursor, "")); second.Total != nil {
		t.Fatalf("total counted again on page 2: %d", *second.Total)
	}
	for _, sort := range []string{"duration", "played"} {
		if rec := get("/api/media?sort="+sort, ""); rec.Code != 200 {
			t.Errorf("sort=%s = %d", sort, rec.Code)
		}
	}
	if r := decodeBody[listResponse](t, get("/api/media?sort=random&limit=1", "")); len(r.Items) != 1 || r.NextCursor != "" || r.Total != nil {
		t.Errorf("random page = %+v", r)
	}
	for _, bad := range []string{"sort=junk", "sort=random&after=" + recent.NextCursor, "limit=0", "limit=201", "limit=x", "after=!!!", "after=bm90IGpzb24"} {
		if rec := get("/api/media?"+bad, ""); rec.Code != 400 {
			t.Errorf("%s = %d", bad, rec.Code)
		}
	}
}
