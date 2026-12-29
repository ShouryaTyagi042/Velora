package api

import (
	"errors"
	"net/http"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
)

const (
	// A position may run slightly past the reported duration (players round differently).
	positionSlackMs = 5_000
	// Client clocks drift; a timestamp further ahead than this is clamped to now, so one bad
	// clock can't freeze a row (every honest update would look older).
	maxClockSkew  = 5 * time.Minute
	continueLimit = 20
	maxDurationMs = 7 * 24 * 3600 * 1000
	maxPageCount  = 100_000
)

type progressHandlers struct {
	media    media.Repository
	progress progress.Store
	now      func() time.Time
}

type progressRequest struct {
	PositionMs *int64     `json:"positionMs"`
	DurationMs *int64     `json:"durationMs"`
	Page       *int       `json:"page"`
	PageCount  *int       `json:"pageCount"`
	ClientTs   *time.Time `json:"clientTs"`
}

type progressResponse struct {
	media.Progress
}

func (h *progressHandlers) put(w http.ResponseWriter, r *http.Request) error {
	var req progressRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	if req.ClientTs == nil || req.ClientTs.IsZero() {
		return validation("clientTs is required (RFC 3339)")
	}
	at := req.ClientTs.UTC()
	if now := h.now().UTC(); at.After(now.Add(maxClockSkew)) {
		at = now
	}

	m, err := h.media.Get(r.Context(), userID(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	user := userID(r)
	var p media.Progress
	switch m.Kind {
	case media.KindVideo:
		if req.PositionMs == nil || req.DurationMs == nil || req.Page != nil || req.PageCount != nil {
			return validation("a video takes positionMs and durationMs")
		}
		pos, dur := *req.PositionMs, *req.DurationMs
		if dur <= 0 || dur > maxDurationMs || pos < 0 || pos > dur+positionSlackMs {
			return validation("need 0 <= positionMs <= durationMs, 0 < durationMs <= 7 days")
		}
		p, err = h.progress.PutVideo(r.Context(), user, m.ID, min(pos, dur), dur, at)
	case media.KindComic:
		if req.Page == nil || req.PageCount == nil || req.PositionMs != nil || req.DurationMs != nil {
			return validation("a comic takes page and pageCount")
		}
		page, count := *req.Page, *req.PageCount
		if count < 1 || count > maxPageCount || page < 1 || page > count {
			return validation("need 1 <= page <= pageCount <= %d", maxPageCount)
		}
		p, err = h.progress.PutComic(r.Context(), user, m.ID, page, count, at)
	}
	if err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, progressResponse{p})
	return nil
}

func (h *progressHandlers) get(w http.ResponseWriter, r *http.Request) error {
	m, err := h.media.Get(r.Context(), userID(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	p, err := h.progress.Get(r.Context(), userID(r), m.ID)
	if errors.Is(err, progress.ErrNotFound) {
		return notFound("not started")
	}
	if err != nil {
		return err
	}
	respondJSON(w, http.StatusOK, progressResponse{p})
	return nil
}

type continueResponse struct {
	Watching []media.Media `json:"watching"`
	Reading  []media.Media `json:"reading"`
}

func (h *progressHandlers) continueRows(r *http.Request, kind media.Kind) ([]media.Media, error) {
	rows, err := h.progress.Continue(r.Context(), userID(r), kind, continueLimit)
	if err != nil {
		return nil, err
	}
	out := make([]media.Media, 0, len(rows))
	for _, p := range rows {
		m, err := h.media.Get(r.Context(), userID(r), p.MediaID)
		if errors.Is(err, media.ErrNotFound) {
			continue // went missing between the two reads
		}
		if err != nil {
			return nil, err
		}
		m.Progress = &p
		out = append(out, m)
	}
	return out, nil
}

func (h *progressHandlers) continueHandler(w http.ResponseWriter, r *http.Request) error {
	watching, err := h.continueRows(r, media.KindVideo)
	if err != nil {
		return err
	}
	reading, err := h.continueRows(r, media.KindComic)
	if err != nil {
		return err
	}
	respondJSONCached(w, r, continueResponse{Watching: watching, Reading: reading})
	return nil
}

// attachProgress fills Media.Progress for the requesting user, in one query for the batch.
func attachProgress(r *http.Request, store progress.Store, items []media.Media) error {
	if store == nil || len(items) == 0 {
		return nil
	}
	ids := make([]string, len(items))
	for i, m := range items {
		ids[i] = m.ID
	}
	rows, err := store.ForMedia(r.Context(), userID(r), ids)
	if err != nil {
		return err
	}
	for i := range items {
		if p, ok := rows[items[i].ID]; ok {
			items[i].Progress = &p
		}
	}
	return nil
}
