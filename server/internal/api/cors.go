package api

import (
	"net/http"
	"net/url"
	"strings"
)

// CORS lets the Expo web build, served by Metro on another port, call the API from a browser.
// The phone app doesn't need it: CORS is a browser rule.
//
// Off unless origins are configured (VELORA_CORS_ORIGINS). Each entry is an exact origin
// ("http://localhost:8081") or one with a wildcard host ("http://*:8081": any host on that
// scheme and port, so a changed LAN IP keeps working in development).
//
// Auth is a bearer token, never a cookie, so credentials are not allowed: a page on an allowed
// origin can only act with a token it already holds.
//
// It runs before RequireUser and the rate limits, because a browser preflight (OPTIONS) carries
// no token and must not be answered 401 or 405.
type CORS struct {
	exact    map[string]bool
	wildcard []originPattern // scheme + port, any host
}

type originPattern struct{ scheme, port string }

// NewCORS parses the allowed origins. Empty input returns nil: CORS is off.
func NewCORS(origins []string) *CORS {
	c := &CORS{exact: map[string]bool{}}
	for _, o := range origins {
		o = strings.TrimRight(strings.TrimSpace(o), "/")
		if o == "" {
			continue
		}
		if scheme, rest, ok := strings.Cut(o, "://*"); ok && (rest == "" || strings.HasPrefix(rest, ":")) {
			c.wildcard = append(c.wildcard, originPattern{scheme: scheme, port: strings.TrimPrefix(rest, ":")})
			continue
		}
		c.exact[o] = true
	}
	if len(c.exact) == 0 && len(c.wildcard) == 0 {
		return nil
	}
	return c
}

// ParseOrigins splits a comma-separated VELORA_CORS_ORIGINS value.
func ParseOrigins(s string) []string {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return strings.Split(s, ",")
}

func (c *CORS) allowed(origin string) bool {
	if c.exact[origin] {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" || u.Path != "" || u.RawQuery != "" || u.User != nil {
		return false
	}
	for _, p := range c.wildcard {
		if u.Scheme == p.scheme && u.Port() == p.port {
			return true
		}
	}
	return false
}

// Headers the web app reads from responses (JS can only see the CORS-safelisted ones otherwise).
const corsExpose = "ETag, Retry-After, Location, X-Request-ID, Content-Range, Accept-Ranges, Content-Length"

// Middleware applies the policy.
func (c *CORS) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		h := w.Header()
		h.Add("Vary", "Origin")
		if origin == "" || !c.allowed(origin) {
			next.ServeHTTP(w, r)
			return
		}
		h.Set("Access-Control-Allow-Origin", origin)
		h.Set("Access-Control-Expose-Headers", corsExpose)
		// The browser may load media cross-origin, which SecurityHeaders' same-site CORP blocks.
		h.Set("Cross-Origin-Resource-Policy", "cross-origin")

		if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
			h.Add("Vary", "Access-Control-Request-Method")
			h.Add("Vary", "Access-Control-Request-Headers")
			h.Set("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, DELETE")
			h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type, If-None-Match, Range, X-Request-ID")
			h.Set("Access-Control-Max-Age", "600")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
