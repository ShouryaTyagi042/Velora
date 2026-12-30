package api

import (
	"errors"
	"io/fs"
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

type thumbHandlers struct {
	repo   media.Repository
	cache  Files // VELORA_CACHE_DIR
	comics *comicHandlers
}

type pendingBody struct {
	Status string `json:"status"`
}

// thumbnail serves a video's extracted JPEG, or a comic's first page. A video whose
// extraction hasn't run yet gets 202 + Retry-After: the client shows a placeholder.
func (h *thumbHandlers) thumbnail(w http.ResponseWriter, r *http.Request) error {
	m, err := h.repo.Get(r.Context(), userID(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	if m.Kind == media.KindComic {
		r.SetPathValue("n", "1")
		return h.comics.page(w, r)
	}
	return h.videoThumbnail(w, r, m)
}

// binThumbnail is thumbnail for an item in the bin, which every other endpoint hides.
func (h *thumbHandlers) binThumbnail(w http.ResponseWriter, r *http.Request) error {
	m, err := h.repo.GetBinned(r.Context(), userID(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	return h.videoThumbnail(w, r, m)
}

func (h *thumbHandlers) videoThumbnail(w http.ResponseWriter, r *http.Request, m media.Media) error {
	if m.Video == nil || m.Video.ThumbPath == "" || h.cache == nil {
		w.Header().Set("Retry-After", "5")
		w.Header().Set("Cache-Control", "no-store")
		respondJSON(w, http.StatusAccepted, pendingBody{Status: "pending"})
		return nil
	}
	f, err := h.cache.Open(m.Video.ThumbPath)
	if errors.Is(err, fs.ErrNotExist) {
		// The cache was cleared: say pending; the next extraction round regenerates it.
		w.Header().Set("Retry-After", "30")
		respondJSON(w, http.StatusAccepted, pendingBody{Status: "pending"})
		return nil
	}
	if err != nil {
		return err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "image/jpeg")
	cacheFor(w, r, m.Version())
	http.ServeContent(w, r, "", info.ModTime(), f)
	return nil
}
