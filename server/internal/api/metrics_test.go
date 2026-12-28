package api

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/memstore"
	"github.com/ShouryaTyagi042/Velora/server/internal/metrics"
)

func TestMetricsEndpoint(t *testing.T) {
	reg := metrics.New()
	h := NewHandler(Deps{Media: memstore.New(media.Media{ID: "1", Kind: media.KindVideo}), Metrics: reg})
	for _, p := range []string{"/api/media/1", "/api/media/2", "/nope"} {
		h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", p, nil))
	}
	req := httptest.NewRequest("GET", "/metrics", nil)
	req.RemoteAddr = "127.0.0.1:5555"
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	body := rec.Body.String()
	for _, want := range []string{
		`route="GET /api/media/{id}",status="2xx"} 1`,
		`route="GET /api/media/{id}",status="4xx"} 1`,
		`route="unmatched"`,
	} {
		if !strings.Contains(body, want) {
			t.Errorf("missing %q in:\n%s", want, body)
		}
	}
	remote := httptest.NewRequest("GET", "/metrics", nil)
	remote.RemoteAddr = "192.0.2.9:5555"
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, remote)
	if rec.Code != 404 {
		t.Fatalf("metrics from the LAN = %d", rec.Code)
	}
}
