// Package api is Velora's HTTP layer. It depends on media.Repository, never on a concrete store.
package api

import (
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Deps is everything the handlers need. main builds it; tests build it with memstore.
type Deps struct {
	Media media.Repository
}

// NewHandler returns the whole API with middleware applied.
func NewHandler(d Deps) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /health", HandlerE(health))

	m := &mediaHandlers{repo: d.Media}
	mux.Handle("GET /api/media", HandlerE(m.list))
	mux.Handle("GET /api/media/{id}", HandlerE(m.get))
	mux.Handle("GET /api/media/{id}/thumbnail", HandlerE(notImplemented))

	return Chain(mux, RequestID, Logging, Recover)
}

func health(w http.ResponseWriter, r *http.Request) error {
	respondJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	return nil
}

func notImplemented(w http.ResponseWriter, r *http.Request) error {
	return &Error{Status: http.StatusNotImplemented, Code: "not_implemented", Message: "not implemented yet"}
}
