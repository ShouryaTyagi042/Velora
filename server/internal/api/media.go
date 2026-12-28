package api

import (
	"net/http"
	"strings"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
)

const maxActorLen = 200

type mediaHandlers struct {
	repo     media.Repository
	progress progress.Store
}

type listResponse struct {
	Items []media.Media `json:"items"`
}

func (h *mediaHandlers) list(w http.ResponseWriter, r *http.Request) error {
	q := r.URL.Query()
	f := media.ListFilter{Kind: media.Kind(q.Get("kind")), Actor: q.Get("actor"), Query: strings.TrimSpace(q.Get("q"))}
	if f.Kind != "" && !f.Kind.Valid() {
		return validation("kind must be video or comic")
	}
	if q.Has("actor") && (strings.TrimSpace(f.Actor) == "" || len(f.Actor) > maxActorLen) {
		return validation("actor must be non-empty and at most %d bytes", maxActorLen)
	}
	if len(f.Query) > maxActorLen {
		return validation("q must be at most %d bytes", maxActorLen)
	}
	items, err := h.repo.List(r.Context(), f)
	if err != nil {
		return err
	}
	if err := attachProgress(r, h.progress, items); err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, listResponse{Items: items})
	return nil
}

func (h *mediaHandlers) get(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	m, err := h.repo.Get(r.Context(), id)
	if err != nil {
		return err
	}
	one := []media.Media{m}
	if err := attachProgress(r, h.progress, one); err != nil {
		return err
	}
	m = one[0]
	respondJSON(w, http.StatusOK, m)
	return nil
}
