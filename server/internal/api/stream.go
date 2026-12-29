package api

import (
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"os"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Files is the library root opened once as an os.Root. Every open goes through it, so
// "..", absolute paths and symlinks out of the library are refused by the OS layer, not by
// string checks — and the client never sends a path anyway, only an id.
type Files interface {
	Open(name string) (*os.File, error)
}

type streamHandlers struct {
	repo  media.Repository
	files Files
}

// stream serves a video with byte ranges. http.ServeContent handles Range, If-Range,
// If-Modified-Since, HEAD, 206/416 and Content-Range; the player's own TCP reads are the
// throttle, so memory stays flat however big the file is (ADR 005).
func (h *streamHandlers) stream(w http.ResponseWriter, r *http.Request) error {
	m, err := h.repo.Get(r.Context(), userID(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	if m.Kind != media.KindVideo {
		return validation("media %s is a %s, not a video", m.ID, m.Kind)
	}
	f, err := h.files.Open(m.RelPath)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			slog.Warn("media file vanished; rescan", "id", m.ID, "path", m.RelPath)
			return notFound("media file is gone; rescan the library")
		}
		return err
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", m.MimeType) // set, so ServeContent doesn't sniff
	w.Header().Set("Cache-Control", "private, max-age=0, must-revalidate")
	http.ServeContent(w, r, "", info.ModTime(), f)
	return nil
}
