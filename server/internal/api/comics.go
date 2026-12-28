package api

import (
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"path"
	"strconv"

	"github.com/ShouryaTyagi042/Velora/server/internal/comics"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

type comicHandlers struct {
	repo  media.Repository
	files Files
}

// Version is what clients put in ?v= on immutable URLs: it changes whenever the source
// file (or, for a comic, its newest page) changes, so a cached copy is never stale.
func Version(m media.Media) string {
	return strconv.FormatInt(m.ModTime.UnixMilli(), 10)
}

// cacheFor marks a response immutable only when the request named the current version;
// anything else revalidates via Last-Modified, so an old ?v= can't pin stale bytes forever.
func cacheFor(w http.ResponseWriter, r *http.Request, version string) {
	if v := r.URL.Query().Get("v"); v != "" && v == version {
		w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "private, no-cache")
	}
}

func (h *comicHandlers) comic(r *http.Request) (media.Media, error) {
	m, err := h.repo.Get(r.Context(), r.PathValue("id"))
	if err != nil {
		return m, err
	}
	if m.Kind != media.KindComic || m.Comic == nil {
		return m, notFound("media %s is not a comic", m.ID)
	}
	return m, nil
}

type pagesResponse struct {
	PageCount int    `json:"pageCount"`
	Version   string `json:"version"`
}

func (h *comicHandlers) pages(w http.ResponseWriter, r *http.Request) error {
	m, err := h.comic(r)
	if err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, pagesResponse{PageCount: m.Comic.PageCount, Version: Version(m)})
	return nil
}

// page serves page n (1-based) as a plain file: ranges, Last-Modified, 304s for free.
func (h *comicHandlers) page(w http.ResponseWriter, r *http.Request) error {
	n, err := strconv.Atoi(r.PathValue("n"))
	if err != nil {
		return validation("page must be a number")
	}
	m, err := h.comic(r)
	if err != nil {
		return err
	}
	if n < 1 || n > len(m.Comic.Pages) {
		return notFound("comic %s has pages 1-%d", m.ID, len(m.Comic.Pages))
	}
	name := m.Comic.Pages[n-1]
	f, err := h.files.Open(path.Join(m.RelPath, name))
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			slog.Warn("comic page vanished; rescan", "id", m.ID, "page", n, "file", name)
			return notFound("page file is gone; rescan the library")
		}
		return err
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", comics.PageMimeType(name))
	cacheFor(w, r, Version(m))
	http.ServeContent(w, r, "", info.ModTime(), f)
	return nil
}
