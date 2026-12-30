package api

import (
	"net/http"
	"strconv"
	"strings"
	"sync/atomic"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
)

// Tier is one rate-limit class. Media is generous (a comic reader fetches pages in bursts, a
// player seeks), the JSON API less so; login has its own strict limiter in authHandlers.
type Tier struct {
	Name      string
	PerMinute int
	Burst     int
}

var (
	TierMedia = Tier{"media", 1200, 300}
	TierAPI   = Tier{"api", 300, 120}
	TierAnon  = Tier{"anonymous", 60, 30} // requests without a session, by IP
)

// RateLimits holds one limiter per tier and counts rejections for /metrics.
type RateLimits struct {
	limiters   map[string]*RateLimiter
	Rejected   map[string]*atomic.Int64
	trustProxy bool
}

func NewRateLimits(trustProxy bool, tiers ...Tier) *RateLimits {
	rl := &RateLimits{limiters: map[string]*RateLimiter{}, Rejected: map[string]*atomic.Int64{}, trustProxy: trustProxy}
	for _, t := range tiers {
		rl.limiters[t.Name] = NewRateLimiter(t.PerMinute, t.Burst)
		rl.Rejected[t.Name] = new(atomic.Int64)
	}
	return rl
}

func mediaPath(p string) bool {
	return strings.HasSuffix(p, "/stream") || strings.Contains(p, "/pages/") || strings.HasSuffix(p, "/thumbnail") ||
		strings.HasSuffix(p, "/preview") || strings.HasSuffix(p, "/face") || strings.HasSuffix(p, "/storyboard") || (strings.HasPrefix(p, "/api/shorts/") && strings.HasSuffix(p, ".mp4"))
}

// Middleware limits per key: the signed-in user when there is one (so a household behind one
// NAT isn't one bucket), otherwise the client IP. It runs after RequireUser.
func (rl *RateLimits) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/health" || r.URL.Path == "/metrics" {
			next.ServeHTTP(w, r)
			return
		}
		tier, key := TierAnon.Name, "ip:"+ClientIP(r, rl.trustProxy)
		if u, ok := r.Context().Value(userKey).(auth.User); ok {
			key = "user:" + strconv.FormatInt(u.ID, 10)
			tier = TierAPI.Name
			if mediaPath(r.URL.Path) {
				tier = TierMedia.Name
			}
		}
		lim, ok := rl.limiters[tier]
		if !ok {
			next.ServeHTTP(w, r)
			return
		}
		if allowed, wait := lim.Allow(key); !allowed {
			rl.Rejected[tier].Add(1)
			writeError(w, r, tooManyRequests(w, wait))
			return
		}
		next.ServeHTTP(w, r)
	})
}
