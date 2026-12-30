package api

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Framer takes one picture out of a video, into the cache.
type Framer interface {
	Frame(ctx context.Context, relPath, cachePath string, at time.Duration) error
}

// frameTimeout bounds a request that waits for ffmpeg; a fast seek takes well under a second.
const frameTimeout = 20 * time.Second

type faceHandlers struct {
	repo   media.Repository
	cache  Files
	framer Framer
}

type faceRequest struct {
	MediaID    string `json:"mediaId"`
	PositionMs *int64 `json:"positionMs"`
}

// set makes the frame on screen at a position of a video the picture of an actor in it.
func (h *faceHandlers) set(w http.ResponseWriter, r *http.Request) error {
	var req faceRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	if req.MediaID == "" || req.PositionMs == nil || *req.PositionMs < 0 {
		return validation("mediaId and a positionMs of 0 or more are required")
	}
	owner, actor := userID(r), r.PathValue("name")
	m, err := h.repo.Get(r.Context(), owner, req.MediaID)
	if err != nil {
		return err
	}
	if m.Kind != media.KindVideo {
		return media.ErrNotVideo
	}
	if !m.HasActor(actor) {
		return notFound("that actor isn't in this video")
	}
	f := media.Face{MediaID: m.ID, AtMs: *req.PositionMs}
	if m.Video != nil && m.Video.DurationMs > 0 {
		f.AtMs = min(f.AtMs, m.Video.DurationMs)
	}
	// Per owner: two accounts never share a file one of them may stop using.
	f.Path = fmt.Sprintf("faces/%d-%s-%s.jpg", owner, m.ID, f.Version())
	if err := h.make(r.Context(), m, f); err != nil {
		return err
	}
	if err := h.repo.SetFace(r.Context(), owner, actor, f); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *faceHandlers) make(ctx context.Context, m media.Media, f media.Face) error {
	ctx, cancel := context.WithTimeout(ctx, frameTimeout)
	defer cancel()
	at := time.Duration(f.AtMs) * time.Millisecond
	// ffmpeg gives the first frame that starts at or after a time; the one on screen started
	// before it, by up to a frame.
	step := 40 * time.Millisecond
	if m.Video != nil && m.Video.FPS > 0 {
		step = time.Duration(float64(time.Second) / m.Video.FPS)
	}
	err := h.framer.Frame(ctx, m.RelPath, f.Path, max(at-step+time.Millisecond, 0))
	if err != nil && ctx.Err() == nil {
		// Nothing left to decode there: containers often claim to be longer than their pictures.
		err = h.framer.Frame(ctx, m.RelPath, f.Path, max(at-time.Second, 0))
	}
	if err != nil {
		return &Error{Status: http.StatusConflict, Code: "conflict",
			Message: "couldn't take a picture there; try another moment", Err: err}
	}
	return nil
}

// clear goes back to the thumbnail of the actor's video. Idempotent.
func (h *faceHandlers) clear(w http.ResponseWriter, r *http.Request) error {
	if err := h.repo.ClearFace(r.Context(), userID(r), r.PathValue("name")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *faceHandlers) get(w http.ResponseWriter, r *http.Request) error {
	owner := userID(r)
	f, err := h.repo.Face(r.Context(), owner, r.PathValue("name"))
	if err != nil {
		return err
	}
	file, err := h.cache.Open(f.Path)
	if errors.Is(err, fs.ErrNotExist) {
		// The cache was cleared. The choice wasn't: take the picture again.
		m, gerr := h.repo.Get(r.Context(), owner, f.MediaID)
		if gerr != nil {
			return gerr
		}
		slog.Info("taking an actor's picture again", "path", f.Path)
		if err := h.make(r.Context(), m, f); err != nil {
			return err
		}
		file, err = h.cache.Open(f.Path)
	}
	if err != nil {
		return err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "image/jpeg")
	cacheFor(w, r, f.Version())
	http.ServeContent(w, r, "", info.ModTime(), file)
	return nil
}
