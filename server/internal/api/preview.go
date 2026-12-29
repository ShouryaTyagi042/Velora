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
	f, err := h.cache.Open(m.Video.PreviewPath)
	if errors.Is(err, fs.ErrNotExist) {
		return notFound("preview file is gone; it will be regenerated")
	}
	if err != nil {
		return err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "video/mp4")
	cacheFor(w, r, m.Version())
	http.ServeContent(w, r, "", info.ModTime(), f)
	return nil
}
