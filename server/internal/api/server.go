// Package api is Velora's HTTP layer. It depends on media.Repository, never on a concrete store.
package api

import (
	"context"
	"net/http"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/jobs"
	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/metrics"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
)

// Scanner rescans one account's folder. *library.Library satisfies it.
type Scanner interface {
	ScanUser(ctx context.Context, userID int64) (library.Report, error)
}

// Deps is everything the handlers need. main builds it; tests build it with memstore.
type Deps struct {
	Media    media.Repository
	Library  Scanner           // nil disables POST /api/scan
	Jobs     *jobs.Registry    // scans run as jobs here; nil runs them inside the request
	Files    Files             // the library root; nil disables streaming
	Cache    Files             // the cache root (thumbnails, previews, shorts)
	Progress progress.Store    // nil disables progress endpoints
	Auth     *auth.Service     // nil: no authentication (tests only — main always sets it)
	Shorts   ShortsStore       // nil disables the shorts endpoints
	Frames   Framer            // nil (no ffmpeg) disables choosing a frame as an actor's picture
	Metrics  *metrics.Registry // nil disables /metrics and request metrics
	Health   []Check           // readiness checks behind GET /health
	Bin      Deleter           // nil disables deleting for good; the bin itself always works
	Limits   *RateLimits       // nil: no per-user/IP rate limits (login keeps its own)
	// TrustProxy reads the client IP from X-Forwarded-For (behind Caddy, M16).
	TrustProxy bool
	// CORS lets a browser (the Expo web build) call the API; nil: off.
	CORS *CORS
}

// NewHandler returns the whole API with middleware applied.
func NewHandler(d Deps) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /health", healthHandler(d.Health))

	m := &mediaHandlers{repo: d.Media, progress: d.Progress}
	mux.Handle("GET /api/media", HandlerE(m.list))
	mux.Handle("GET /api/media/{id}", HandlerE(m.get))

	bh := &binHandlers{repo: d.Media, deleter: d.Bin}
	mux.Handle("POST /api/media/{id}/bin", HandlerE(bh.add))
	mux.Handle("GET /api/bin", HandlerE(bh.list))
	mux.Handle("POST /api/bin/{id}/restore", HandlerE(bh.restore))
	if d.Bin != nil {
		mux.Handle("POST /api/bin/delete", HandlerE(bh.delete))
	}

	if d.Progress != nil {
		ph := &progressHandlers{media: d.Media, progress: d.Progress, now: time.Now}
		mux.Handle("PUT /api/media/{id}/progress", HandlerE(ph.put))
		mux.Handle("GET /api/media/{id}/progress", HandlerE(ph.get))
		mux.Handle("GET /api/continue", HandlerE(ph.continueHandler))
	}

	if d.Shorts != nil && d.Cache != nil {
		sh := &shortsHandlers{store: d.Shorts, cache: d.Cache}
		mux.Handle("GET /api/shorts", HandlerE(sh.feed))
		mux.Handle("GET /api/shorts/actors", HandlerE(sh.actors))
		mux.Handle("GET /api/shorts/{id}/{file}", HandlerE(sh.clip))
	}

	a := &actorHandlers{repo: d.Media}
	mux.Handle("GET /api/actors", HandlerE(a.list))
	mux.Handle("POST /api/media/{id}/actors", HandlerE(a.add))
	mux.Handle("DELETE /api/media/{id}/actors/{name}", HandlerE(a.remove))
	mux.Handle("PUT /api/actors/{name}/portrait", HandlerE(a.setPortrait))
	mux.Handle("DELETE /api/actors/{name}/portrait", HandlerE(a.clearPortrait))
	if d.Frames != nil && d.Cache != nil {
		fh := &faceHandlers{repo: d.Media, cache: d.Cache, framer: d.Frames}
		mux.Handle("PUT /api/actors/{name}/face", HandlerE(fh.set))
		mux.Handle("DELETE /api/actors/{name}/face", HandlerE(fh.clear))
		mux.Handle("GET /api/actors/{name}/face", HandlerE(fh.get))
	}

	sv := &savedHandlers{repo: d.Media}
	mux.Handle("PUT /api/media/{id}/favorite", sv.set(media.Favorites, true))
	mux.Handle("DELETE /api/media/{id}/favorite", sv.set(media.Favorites, false))
	mux.Handle("PUT /api/media/{id}/watch-later", sv.set(media.WatchLater, true))
	mux.Handle("DELETE /api/media/{id}/watch-later", sv.set(media.WatchLater, false))
	mux.Handle("GET /api/tags", HandlerE(sv.tags))
	mux.Handle("PUT /api/tags/{name}/cover", HandlerE(sv.setTagCover))
	mux.Handle("DELETE /api/tags/{name}/cover", HandlerE(sv.clearTagCover))
	mux.Handle("POST /api/media/{id}/tags", HandlerE(sv.addTag))
	mux.Handle("DELETE /api/media/{id}/tags/{name}", HandlerE(sv.removeTag))
	if d.Files != nil {
		st := &streamHandlers{repo: d.Media, files: d.Files}
		mux.Handle("GET /api/media/{id}/stream", HandlerE(st.stream)) // GET also matches HEAD
		ch := &comicHandlers{repo: d.Media, files: d.Files}
		mux.Handle("GET /api/media/{id}/pages", HandlerE(ch.pages))
		mux.Handle("GET /api/media/{id}/pages/{n}", HandlerE(ch.page))
		th := &thumbHandlers{repo: d.Media, cache: d.Cache, comics: ch}
		mux.Handle("GET /api/media/{id}/thumbnail", HandlerE(th.thumbnail))
		mux.Handle("GET /api/media/{id}/preview", HandlerE(th.preview))
		mux.Handle("GET /api/media/{id}/storyboard", HandlerE(th.storyboard))
		mux.Handle("GET /api/bin/{id}/thumbnail", HandlerE(th.binThumbnail))
	}
	if d.Library != nil {
		mux.Handle("POST /api/scan", HandlerE(scanHandler(d.Library, d.Jobs)))
	}
	if d.Jobs != nil {
		jh := &jobHandlers{jobs: d.Jobs}
		mux.Handle("GET /api/jobs", HandlerE(jh.list))
		mux.Handle("GET /api/jobs/{id}", HandlerE(jh.get))
	}

	mws := []Middleware{RequestID, SecurityHeaders, Logging, Recover}
	if d.Metrics != nil {
		mux.Handle("GET /metrics", loopbackOnly(d.TrustProxy, d.Metrics.Handler()))
		mws = []Middleware{RequestID, SecurityHeaders, Metrics(d.Metrics), Logging, Recover}
	}
	if d.CORS != nil {
		mws = append(mws, d.CORS.Middleware) // before auth: preflights carry no token
	}
	if d.Auth != nil {
		ah := &authHandlers{svc: d.Auth, limiter: NewRateLimiter(10, 5), trustProxy: d.TrustProxy}
		mux.Handle("POST /api/auth/login", HandlerE(ah.login))
		mux.Handle("POST /api/auth/logout", HandlerE(ah.logout))
		mux.Handle("GET /api/auth/me", HandlerE(ah.me))
		mws = append(mws, RequireUser(d.Auth))
	}
	if d.Limits != nil {
		mws = append(mws, d.Limits.Middleware)
	}
	return Chain(capturePattern(mux), mws...)
}

type scanStarted struct {
	JobID   string `json:"jobId"`
	Started bool   `json:"started"` // false: a scan was already running; this is its id
}

// scanHandler rescans the signed-in user's folder (<root>/<username>/) as a background job and
// answers 202 straight away: the request doesn't wait for the disk walk. The job is the
// user's, so only they see its report (it names their files). Without a job registry (tests)
// it scans inline and returns the report.
func scanHandler(lib Scanner, reg *jobs.Registry) HandlerE {
	return func(w http.ResponseWriter, r *http.Request) error {
		user := userID(r)
		if reg == nil {
			rep, err := lib.ScanUser(r.Context(), user)
			if err != nil {
				return err
			}
			respondJSON(w, http.StatusOK, rep)
			return nil
		}
		job, started := reg.StartOnceFor(user, "scan", func(ctx context.Context, j *jobs.Job) (any, error) {
			rep, err := lib.ScanUser(ctx, user)
			if err != nil {
				return nil, err
			}
			j.SetTotal(rep.Found)
			j.Add(rep.Found)
			return rep, nil
		})
		w.Header().Set("Location", "/api/jobs/"+job.ID)
		respondJSON(w, http.StatusAccepted, scanStarted{JobID: job.ID, Started: started})
		return nil
	}
}

type jobHandlers struct{ jobs *jobs.Registry }

type jobList struct {
	Items []jobs.Snapshot `json:"items"`
}

// Jobs are listed for the user who asked: system jobs plus their own, never another user's.
func (h *jobHandlers) list(w http.ResponseWriter, r *http.Request) error {
	user := userID(r)
	items := []jobs.Snapshot{}
	for _, s := range h.jobs.List() {
		if s.VisibleTo(user) {
			items = append(items, s)
		}
	}
	respondJSON(w, http.StatusOK, jobList{Items: items})
	return nil
}

func (h *jobHandlers) get(w http.ResponseWriter, r *http.Request) error {
	s, ok := h.jobs.Get(r.PathValue("id"))
	if !ok || !s.VisibleTo(userID(r)) {
		return notFound("no job %s (finished jobs are kept for a while, not forever)", r.PathValue("id"))
	}
	w.Header().Set("Cache-Control", "no-store")
	respondJSON(w, http.StatusOK, s)
	return nil
}
