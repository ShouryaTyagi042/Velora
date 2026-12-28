package api

import (
	"context"
	"net"
	"net/http"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/metrics"
)

type routeHolder struct{ pattern string }

const routeKey ctxKey = 200

// Metrics records every request's route, status and latency. The route comes from the mux
// pattern (captured by capturePattern inside the mux), so /api/media/41 and /api/media/42 are one
// series, not two.
func Metrics(reg *metrics.Registry) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			holder := &routeHolder{}
			sw := &statusWriter{ResponseWriter: w}
			next.ServeHTTP(sw, r.WithContext(context.WithValue(r.Context(), routeKey, holder)))
			status := sw.status
			if status == 0 {
				status = http.StatusOK
			}
			route := holder.pattern
			if route == "" && status == http.StatusUnauthorized {
				route = "unauthenticated" // stopped by RequireUser before the mux routed it
			}
			reg.Observe(r.Method, route, status, time.Since(start))
		})
	}
}

// capturePattern wraps the mux. ServeMux writes the matched pattern into r.Pattern of the
// request it was given, so it can be read once the mux returns (no second match).
func capturePattern(mux *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mux.ServeHTTP(w, r)
		if h, ok := r.Context().Value(routeKey).(*routeHolder); ok {
			h.pattern = r.Pattern
		}
	})
}

// loopbackOnly lets a request through only from this machine (Prometheus or curl on the box).
// Behind a proxy with TrustProxy, the forwarded client address is what's checked.
func loopbackOnly(trustProxy bool, h http.Handler) HandlerE {
	return func(w http.ResponseWriter, r *http.Request) error {
		ip := net.ParseIP(ClientIP(r, trustProxy))
		if ip == nil || !ip.IsLoopback() {
			return notFound("not found")
		}
		h.ServeHTTP(w, r)
		return nil
	}
}
