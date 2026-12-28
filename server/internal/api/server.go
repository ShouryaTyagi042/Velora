// Package api is Velora's HTTP layer. It depends on media.Repository, never on a concrete store.
package api

import (
	"context"
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Scanner runs a library scan. *library.Library satisfies it.
type Scanner interface {
	Scan(ctx context.Context) (library.Report, error)
}

// Deps is everything the handlers need. main builds it; tests build it with memstore.
type Deps struct {
	Media   media.Repository
	Library Scanner // nil disables POST /api/scan
	Files   Files   // the library root; nil disables streaming
}

// NewHandler returns the whole API with middleware applied.
func NewHandler(d Deps) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /health", HandlerE(health))

	m := &mediaHandlers{repo: d.Media}
	mux.Handle("GET /api/media", HandlerE(m.list))
	mux.Handle("GET /api/media/{id}", HandlerE(m.get))
	mux.Handle("GET /api/media/{id}/thumbnail", HandlerE(notImplemented))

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
	}
	if d.Library != nil {
		mux.Handle("POST /api/scan", HandlerE(scanHandler(d.Library)))
	}

	return Chain(mux, RequestID, Logging, Recover)
}

func health(w http.ResponseWriter, r *http.Request) error {
	respondJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	return nil
}

func notImplemented(w http.ResponseWriter, r *http.Request) error {
	return &Error{Status: http.StatusNotImplemented, Code: "not_implemented", Message: "not implemented yet"}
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
