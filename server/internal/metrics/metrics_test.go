package metrics

import (
	"bytes"
	"strings"
	"testing"
	"time"
)

func TestExposition(t *testing.T) {
	r := New()
	r.Observe("GET", "GET /api/media/{id}", 200, 3*time.Millisecond)
	r.Observe("GET", "GET /api/media/{id}", 404, 20*time.Millisecond)
	r.Observe("GET", "", 404, time.Millisecond)
	r.Counter("velora_extract_done_total", "Done.", func() float64 { return 7 })
	r.Samples("velora_disk_free_bytes", "Free.", "gauge", func() []Sample {
		return []Sample{{Labels: map[string]string{"dir": "media"}, Value: 1e9}}
	})
	var buf bytes.Buffer
	r.Write(&buf)
	out := buf.String()
	for _, want := range []string{
		`velora_http_requests_total{method="GET",route="GET /api/media/{id}",status="2xx"} 1`,
		`velora_http_requests_total{method="GET",route="GET /api/media/{id}",status="4xx"} 1`,
		`route="unmatched"`,
		`velora_http_request_duration_seconds_bucket{le="0.005",route="GET /api/media/{id}"} 1`,
		`velora_http_request_duration_seconds_bucket{le="+Inf",route="GET /api/media/{id}"} 2`,
		`velora_http_request_duration_seconds_count{route="GET /api/media/{id}"} 2`,
		"velora_extract_done_total 7",
		`velora_disk_free_bytes{dir="media"} 1e+09`,
		"# TYPE velora_goroutines gauge",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("missing %q in:\n%s", want, out)
		}
	}
}

func TestDiskFree(t *testing.T) {
	if n, err := DiskFree(t.TempDir()); err != nil || n == 0 {
		t.Fatalf("DiskFree = %d, %v", n, err)
	}
}
