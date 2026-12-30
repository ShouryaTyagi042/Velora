package api

import (
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

type actorHandlers struct {
	repo media.Repository
}

type actorList struct {
	Items []media.ActorCount `json:"items"`
}

func (h *actorHandlers) list(w http.ResponseWriter, r *http.Request) error {
	items, err := h.repo.ListActors(r.Context(), userID(r))
	if err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, actorList{Items: items})
	return nil
}

func cleanName(raw string, most int) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", validation("name must be non-empty")
	}
	if n := utf8.RuneCountInString(name); n > most || !utf8.ValidString(name) {
		return "", validation("name must be at most %d characters", most)
	}
	return name, nil
}

func actorName(raw string) (string, error) { return cleanName(raw, media.MaxActorName) }

type addActorRequest struct {
	Name string `json:"name"`
}

type portraitRequest struct {
	MediaID string `json:"mediaId"`
}

// setPortrait makes one of an actor's videos their picture.
func (h *actorHandlers) setPortrait(w http.ResponseWriter, r *http.Request) error {
	var req portraitRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	if req.MediaID == "" {
		return validation("mediaId is required")
	}
	return h.portrait(w, r, req.MediaID)
}

// clearPortrait goes back to the automatic choice. Idempotent.
func (h *actorHandlers) clearPortrait(w http.ResponseWriter, r *http.Request) error {
	return h.portrait(w, r, "")
}

func (h *actorHandlers) portrait(w http.ResponseWriter, r *http.Request, mediaID string) error {
	if err := h.repo.SetPortrait(r.Context(), userID(r), r.PathValue("name"), mediaID); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// add links a manual actor. Idempotent: adding an actor the video already has returns 200.
func (h *actorHandlers) add(w http.ResponseWriter, r *http.Request) error {
	var req addActorRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	name, err := actorName(req.Name)
	if err != nil {
		return err
	}
	m, err := h.repo.AddActor(r.Context(), userID(r), r.PathValue("id"), name)
	if err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, m)
	return nil
}

func (h *actorHandlers) remove(w http.ResponseWriter, r *http.Request) error {
	name, err := actorName(r.PathValue("name"))
	if err != nil {
		return err
	}
	if err := h.repo.RemoveActor(r.Context(), userID(r), r.PathValue("id"), name); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
