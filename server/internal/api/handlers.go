// Package api is Velora's HTTP layer. It depends on media.Repository, never on a concrete store.
package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// NewHandler returns the routes for the whole API.
func NewHandler(repo media.Repository) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", health)
	mux.HandleFunc("GET /api/media", listMedia(repo))
	mux.HandleFunc("GET /api/media/{id}", getMedia(repo))
	return mux
}

func health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

type listResponse struct {
	Items []media.Media `json:"items"`
}

func listMedia(repo media.Repository) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		items, err := repo.List(r.Context())
		if err != nil {
			log.Printf("list media: %v", err)
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		writeJSON(w, http.StatusOK, listResponse{Items: items})
	}
}

func getMedia(repo media.Repository) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		m, err := repo.Get(r.Context(), r.PathValue("id"))
		switch {
		case errors.Is(err, media.ErrNotFound):
			http.Error(w, "not found", http.StatusNotFound)
		case err != nil:
			log.Printf("get media: %v", err)
			http.Error(w, "internal error", http.StatusInternalServerError)
		default:
			writeJSON(w, http.StatusOK, m)
		}
	}
}

// writeJSON sets the headers before the first write; after it, they can't change.
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("write json: %v", err)
	}
}
