package api

import (
	"errors"
	"io/fs"
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// preview serves the long-press montage. 404 until it has been generated: the app only asks
// when the media says hasPreview, and otherwise simply doesn't preview.
func (h *thumbHandlers) preview(w http.ResponseWriter, r *http.Request) error {
	m, err := h.repo.Get(r.Context(), userID(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	if m.Kind != media.KindVideo || m.Video == nil || m.Video.PreviewPath == "" || h.cache == nil {
		return notFound("no preview for %s yet", m.ID)
	}
	return h.serve(w, r, m, m.Video.PreviewPath, "video/mp4")
}

// storyboard serves the sheet of seek thumbnails; its layout is in the media's video.storyboard.
func (h *thumbHandlers) storyboard(w http.ResponseWriter, r *http.Request) error {
	m, err := h.repo.Get(r.Context(), userID(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	if m.Video == nil || m.Video.StoryboardPath == "" || h.cache == nil {
		return notFound("no storyboard for %s yet", m.ID)
	}
	return h.serve(w, r, m, m.Video.StoryboardPath, "image/jpeg")
}

// serve sends one of m's generated files, cacheable for good under the current ?v=.
func (h *thumbHandlers) serve(w http.ResponseWriter, r *http.Request, m media.Media, rel, contentType string) error {
	f, err := h.cache.Open(rel)
	if errors.Is(err, fs.ErrNotExist) {
		return notFound("the generated file is gone from the cache")
	}
	if err != nil {
		return err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", contentType)
	cacheFor(w, r, m.Version())
	http.ServeContent(w, r, "", info.ModTime(), f)
	return nil
}
