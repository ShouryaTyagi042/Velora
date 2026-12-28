// Package api is Velora's HTTP layer. It depends on media.Repository, never on a concrete store.
package api

import (
	"context"
	"net/http"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
)

// Scanner runs a library scan. *library.Library satisfies it.
type Scanner interface {
	Scan(ctx context.Context) (library.Report, error)
}

// Deps is everything the handlers need. main builds it; tests build it with memstore.
type Deps struct {
	Media    media.Repository
	Library  Scanner        // nil disables POST /api/scan
	Files    Files          // the library root; nil disables streaming
	Cache    Files          // the cache root (thumbnails, previews, shorts)
	Progress progress.Store // nil disables progress endpoints
	Auth     *auth.Service  // nil: no authentication (tests only — main always sets it)
	// TrustProxy reads the client IP from X-Forwarded-For (behind Caddy, M16).
	TrustProxy bool
}

// NewHandler returns the whole API with middleware applied.
func NewHandler(d Deps) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /health", HandlerE(health))

	m := &mediaHandlers{repo: d.Media, progress: d.Progress}
	mux.Handle("GET /api/media", HandlerE(m.list))
	mux.Handle("GET /api/media/{id}", HandlerE(m.get))

	if d.Progress != nil {
		ph := &progressHandlers{media: d.Media, progress: d.Progress, now: time.Now}
		mux.Handle("PUT /api/media/{id}/progress", HandlerE(ph.put))
		mux.Handle("GET /api/media/{id}/progress", HandlerE(ph.get))
		mux.Handle("GET /api/continue", HandlerE(ph.continueHandler))
	}

	a := &actorHandlers{repo: d.Media}
	mux.Handle("GET /api/actors", HandlerE(a.list))
	mux.Handle("POST /api/media/{id}/actors", HandlerE(a.add))
	mux.Handle("DELETE /api/media/{id}/actors/{name}", HandlerE(a.remove))
	if d.Files != nil {
		st := &streamHandlers{repo: d.Media, files: d.Files}
		mux.Handle("GET /api/media/{id}/stream", HandlerE(st.stream)) // GET also matches HEAD
		ch := &comicHandlers{repo: d.Media, files: d.Files}
		mux.Handle("GET /api/media/{id}/pages", HandlerE(ch.pages))
		mux.Handle("GET /api/media/{id}/pages/{n}", HandlerE(ch.page))
		th := &thumbHandlers{repo: d.Media, cache: d.Cache, comics: ch}
		mux.Handle("GET /api/media/{id}/thumbnail", HandlerE(th.thumbnail))
	}
	if d.Library != nil {
		mux.Handle("POST /api/scan", HandlerE(scanHandler(d.Library)))
	}

	mws := []Middleware{RequestID, Logging, Recover}
	if d.Auth != nil {
		ah := &authHandlers{svc: d.Auth, limiter: NewRateLimiter(10, 5), trustProxy: d.TrustProxy}
		mux.Handle("POST /api/auth/login", HandlerE(ah.login))
		mux.Handle("POST /api/auth/logout", HandlerE(ah.logout))
		mux.Handle("GET /api/auth/me", HandlerE(ah.me))
		mws = append(mws, RequireUser(d.Auth))
	}
	return Chain(mux, mws...)
}

func health(w http.ResponseWriter, r *http.Request) error {
	respondJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	return nil
}

// scanHandler runs a scan inside the request. Synchronous until M13 makes it a job.
func scanHandler(lib Scanner) HandlerE {
	return func(w http.ResponseWriter, r *http.Request) error {
		rep, err := lib.Scan(r.Context())
		if err != nil {
			return err
		}
		respondJSON(w, http.StatusOK, rep)
		return nil
	}
}
