package api

import (
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// savedHandlers are the owner's own order in the library: two lists and their tags.
type savedHandlers struct {
	repo media.Repository
}

// set puts an item on a list or takes it off. Both are idempotent.
func (h *savedHandlers) set(list media.SavedList, on bool) HandlerE {
	return func(w http.ResponseWriter, r *http.Request) error {
		if err := h.repo.SetSaved(r.Context(), userID(r), r.PathValue("id"), list, on); err != nil {
			return err
		}
		w.WriteHeader(http.StatusNoContent)
		return nil
	}
}

type tagList struct {
	Items []media.TagCount `json:"items"`
}

func (h *savedHandlers) tags(w http.ResponseWriter, r *http.Request) error {
	items, err := h.repo.ListTags(r.Context(), userID(r))
	if err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, tagList{Items: items})
	return nil
}

type addTagRequest struct {
	Name string `json:"name"`
}

func (h *savedHandlers) addTag(w http.ResponseWriter, r *http.Request) error {
	var req addTagRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	name, err := cleanName(req.Name, media.MaxTagName)
	if err != nil {
		return err
	}
	m, err := h.repo.AddTag(r.Context(), userID(r), r.PathValue("id"), name)
	if err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, m)
	return nil
}

func (h *savedHandlers) removeTag(w http.ResponseWriter, r *http.Request) error {
	if err := h.repo.RemoveTag(r.Context(), userID(r), r.PathValue("id"), r.PathValue("name")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// setTagCover makes one of a tag's videos stand for it.
func (h *savedHandlers) setTagCover(w http.ResponseWriter, r *http.Request) error {
	id, err := chosenMedia(w, r)
	if err != nil {
		return err
	}
	return h.tagCover(w, r, id)
}

// clearTagCover goes back to the newest item. Idempotent.
func (h *savedHandlers) clearTagCover(w http.ResponseWriter, r *http.Request) error {
	return h.tagCover(w, r, "")
}

func (h *savedHandlers) tagCover(w http.ResponseWriter, r *http.Request, mediaID string) error {
	if err := h.repo.SetTagCover(r.Context(), userID(r), r.PathValue("name"), mediaID); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
