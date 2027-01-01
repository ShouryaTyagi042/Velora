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

// list returns the actors; with kind=anime, the series.
func (h *actorHandlers) list(w http.ResponseWriter, r *http.Request) error {
	kind, err := askedKind(r.URL.Query())
	if err != nil {
		return err
	}
	items, err := h.repo.ListActors(r.Context(), userID(r), kind == media.KindAnime)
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

// chosenMedia reads which item a request chose to stand for something else.
func chosenMedia(w http.ResponseWriter, r *http.Request) (string, error) {
	var req portraitRequest
	if err := decode(w, r, &req); err != nil {
		return "", err
	}
	if req.MediaID == "" {
		return "", validation("mediaId is required")
	}
	return req.MediaID, nil
}

type setPortraitRequest struct {
	portraitRequest
	KeepPicture bool `json:"keepPicture"`
}

// setPortrait makes one of an actor's videos play on their page, and its thumbnail their picture
// unless that is to stay as it is.
func (h *actorHandlers) setPortrait(w http.ResponseWriter, r *http.Request) error {
	var req setPortraitRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	if req.MediaID == "" {
		return validation("mediaId is required")
	}
	return h.portrait(w, r, req.MediaID, req.KeepPicture)
}

// clearPortrait goes back to the automatic choice. Idempotent.
func (h *actorHandlers) clearPortrait(w http.ResponseWriter, r *http.Request) error {
	return h.portrait(w, r, "", false)
}

func (h *actorHandlers) portrait(w http.ResponseWriter, r *http.Request, mediaID string, keepPicture bool) error {
	if err := h.repo.SetPortrait(r.Context(), userID(r), r.PathValue("name"), mediaID, keepPicture); err != nil {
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
