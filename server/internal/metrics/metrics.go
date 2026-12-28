// Package metrics exposes counters, gauges and latency histograms in the Prometheus text format,
// hand-written (ADR 001: no client library for a few dozen lines of text).
package metrics

import (
	"fmt"
	"io"
	"math"
	"net/http"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// Buckets for request latency, in seconds: from a cache hit to a slow scan.
var latencyBuckets = []float64{0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10}

type routeKey struct {
	method, route string
	class         int // status / 100
}

type histogram struct {
	counts []atomic.Int64 // per bucket (non-cumulative), + Inf
	sum    atomic.Int64   // microseconds
	n      atomic.Int64
}

// Registry holds request metrics and the gauges read at scrape time.
type Registry struct {
	mu       sync.Mutex
	requests map[routeKey]*atomic.Int64
	latency  map[string]*histogram // by route

	gauges []gauge
	start  time.Time
}

type gauge struct {
	name, help, kind string
	read             func() []Sample
}

// Sample is one labelled value of a gauge or counter read at scrape time.
type Sample struct {
	Labels map[string]string
	Value  float64
}

func New() *Registry {
	r := &Registry{requests: map[routeKey]*atomic.Int64{}, latency: map[string]*histogram{}, start: time.Now()}
	r.Gauge("velora_goroutines", "Live goroutines.", func() float64 { return float64(runtime.NumGoroutine()) })
	r.Gauge("velora_heap_bytes", "Heap in use.", func() float64 {
		var ms runtime.MemStats
		runtime.ReadMemStats(&ms)
		return float64(ms.HeapInuse)
	})
	r.Gauge("velora_uptime_seconds", "Seconds since start.", func() float64 { return time.Since(r.start).Seconds() })
	return r
}

// Observe records one finished request. route is the mux pattern ("GET /api/media/{id}"), never
// the raw path: ids in labels would make one time series per item.
func (r *Registry) Observe(method, route string, status int, d time.Duration) {
	if route == "" {
		route = "unmatched"
	}
	k := routeKey{method, route, status / 100}
	r.mu.Lock()
	c, ok := r.requests[k]
	if !ok {
		c = new(atomic.Int64)
		r.requests[k] = c
	}
	h, ok := r.latency[route]
	if !ok {
		h = &histogram{counts: make([]atomic.Int64, len(latencyBuckets)+1)}
		r.latency[route] = h
	}
	r.mu.Unlock()
	c.Add(1)
	secs := d.Seconds()
	i, _ := slices.BinarySearch(latencyBuckets, secs)
	h.counts[i].Add(1)
	h.sum.Add(d.Microseconds())
	h.n.Add(1)
}

// Gauge registers a value read at scrape time.
func (r *Registry) Gauge(name, help string, read func() float64) {
	r.Samples(name, help, "gauge", func() []Sample { return []Sample{{Value: read()}} })
}

// Counter registers a monotonically increasing value read at scrape time.
func (r *Registry) Counter(name, help string, read func() float64) {
	r.Samples(name, help, "counter", func() []Sample { return []Sample{{Value: read()}} })
}

// Samples registers a labelled family read at scrape time.
func (r *Registry) Samples(name, help, kind string, read func() []Sample) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.gauges = append(r.gauges, gauge{name, help, kind, read})
}

func labels(m map[string]string) string {
	if len(m) == 0 {
		return ""
	}
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	parts := make([]string, len(keys))
	for i, k := range keys {
		parts[i] = fmt.Sprintf("%s=%q", k, m[k])
	}
	return "{" + strings.Join(parts, ",") + "}"
}

func num(f float64) string {
	if math.IsInf(f, 1) {
		return "+Inf"
	}
	return strconv.FormatFloat(f, 'g', -1, 64)
}

// Write renders every metric in the Prometheus text exposition format.
func (r *Registry) Write(w io.Writer) {
	r.mu.Lock()
	reqKeys := make([]routeKey, 0, len(r.requests))
	for k := range r.requests {
		reqKeys = append(reqKeys, k)
	}
	routes := make([]string, 0, len(r.latency))
	for k := range r.latency {
		routes = append(routes, k)
	}
	gauges := slices.Clone(r.gauges)
	r.mu.Unlock()

	slices.SortFunc(reqKeys, func(a, b routeKey) int {
		return strings.Compare(a.route+a.method+strconv.Itoa(a.class), b.route+b.method+strconv.Itoa(b.class))
	})
	slices.Sort(routes)

	fmt.Fprintln(w, "# HELP velora_http_requests_total Requests by route, method and status class.")
	fmt.Fprintln(w, "# TYPE velora_http_requests_total counter")
	for _, k := range reqKeys {
		r.mu.Lock()
		v := r.requests[k].Load()
		r.mu.Unlock()
		fmt.Fprintf(w, "velora_http_requests_total%s %d\n",
			labels(map[string]string{"method": k.method, "route": k.route, "status": fmt.Sprintf("%dxx", k.class)}), v)
	}

	fmt.Fprintln(w, "# HELP velora_http_request_duration_seconds Request latency by route.")
	fmt.Fprintln(w, "# TYPE velora_http_request_duration_seconds histogram")
	for _, route := range routes {
		r.mu.Lock()
		h := r.latency[route]
		r.mu.Unlock()
		var cum int64
		for i, le := range append(slices.Clone(latencyBuckets), math.Inf(1)) {
			cum += h.counts[i].Load()
			fmt.Fprintf(w, "velora_http_request_duration_seconds_bucket%s %d\n", labels(map[string]string{"route": route, "le": num(le)}), cum)
		}
		fmt.Fprintf(w, "velora_http_request_duration_seconds_sum%s %s\n", labels(map[string]string{"route": route}), num(float64(h.sum.Load())/1e6))
		fmt.Fprintf(w, "velora_http_request_duration_seconds_count%s %d\n", labels(map[string]string{"route": route}), h.n.Load())
	}

	for _, g := range gauges {
		fmt.Fprintf(w, "# HELP %s %s\n# TYPE %s %s\n", g.name, g.help, g.name, g.kind)
		for _, s := range g.read() {
			fmt.Fprintf(w, "%s%s %s\n", g.name, labels(s.Labels), num(s.Value))
		}
	}
}

// Handler serves the metrics page.
func (r *Registry) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		r.Write(w)
	})
}
