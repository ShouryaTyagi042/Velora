package api

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
)

const maxActorLen = 200

type mediaHandlers struct {
	repo     media.Repository
	progress progress.Store
}

type listResponse struct {
	Items      []media.Media `json:"items"`
	NextCursor string        `json:"nextCursor,omitempty"`
	Total      *int          `json:"total,omitempty"` // of all pages; on the first page only
}

const (
	defaultLimit = 60
	maxLimit     = 200
)

func encodeCursor(c media.Cursor) string {
	b, _ := json.Marshal(c)
	return base64.RawURLEncoding.EncodeToString(b)
}

func decodeCursor(s string) (*media.Cursor, error) {
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil || len(b) > 1024 {
		return nil, validation("after is not a valid cursor")
	}
	var c media.Cursor
	if err := json.Unmarshal(b, &c); err != nil || c.ID == "" {
		return nil, validation("after is not a valid cursor")
	}
	return &c, nil
}

// askedKind reads the kind a request narrows itself to; "" is any.
func askedKind(q url.Values) (media.Kind, error) {
	k := media.Kind(q.Get("kind"))
	if k != "" && !k.Askable() {
		return "", validation("kind must be video, anime, video,anime or comic")
	}
	return k, nil
}

func (h *mediaHandlers) list(w http.ResponseWriter, r *http.Request) error {
	q := r.URL.Query()
	kind, err := askedKind(q)
	if err != nil {
		return err
	}
	f := media.ListFilter{Kind: kind, Actor: q.Get("actor"), Query: strings.TrimSpace(q.Get("q")),
		Tag: strings.TrimSpace(q.Get("tag")), List: media.SavedList(q.Get("list"))}
	if q.Has("actor") && (strings.TrimSpace(f.Actor) == "" || len(f.Actor) > maxActorLen) {
		return validation("actor must be non-empty and at most %d bytes", maxActorLen)
	}
	if q.Has("tag") && (f.Tag == "" || len(f.Tag) > maxActorLen) {
		return validation("tag must be non-empty and at most %d bytes", maxActorLen)
	}
	if f.List != "" && !f.List.Valid() {
		return validation("list must be favorites or watch-later")
	}
	if len(f.Query) > maxActorLen {
		return validation("q must be at most %d bytes", maxActorLen)
	}
	switch s := media.Sort(q.Get("sort")); s {
	case "":
		f.Sort = media.SortTitle
	case media.SortTitle, media.SortRecent, media.SortDuration, media.SortPlayed, media.SortRandom:
		f.Sort = s
	case media.SortSaved:
		if f.List == "" {
			return validation("sort=saved needs a list")
		}
		f.Sort = s
	default:
		return validation("sort must be title, recent, duration, played, random or saved")
	}
	switch o := q.Get("order"); o {
	case "":
	case "asc", "desc":
		f.Reverse = (o == "asc") != f.Sort.Ascending()
	default:
		return validation("order must be asc or desc")
	}
	limit := defaultLimit
	if v := q.Get("limit"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > maxLimit {
			return validation("limit must be 1-%d", maxLimit)
		}
		limit = n
	}
	f.Limit = limit + 1 // one extra row says whether there is a next page
	if v := q.Get("after"); v != "" {
		if f.Sort == media.SortRandom {
			return validation("sort=random has no next page")
		}
		c, err := decodeCursor(v)
		if err != nil {
			return err
		}
		f.After = c
	}
	items, err := h.repo.List(r.Context(), userID(r), f)
	if errors.Is(err, media.ErrNotFound) {
		return validation("after is not a valid cursor")
	}
	if err != nil {
		return err
	}
	var next string
	if len(items) > limit {
		items = items[:limit]
		if f.Sort != media.SortRandom {
			next = encodeCursor(media.CursorAfter(items[limit-1]))
		}
	}
	if err := attachProgress(r, h.progress, items); err != nil {
		return err
	}
	res := listResponse{Items: items, NextCursor: next}
	if f.After == nil && f.Sort != media.SortRandom {
		n := len(items)
		if next != "" { // otherwise this page is all there is
			if n, err = h.repo.Count(r.Context(), userID(r), f); err != nil {
				return err
			}
		}
		res.Total = &n
	}
	respondJSONCached(w, r, res)
	return nil
}

func (h *mediaHandlers) get(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	m, err := h.repo.Get(r.Context(), userID(r), id)
	if err != nil {
		return err
	}
	one := []media.Media{m}
	if err := attachProgress(r, h.progress, one); err != nil {
		return err
	}
	m = one[0]
	respondJSON(w, http.StatusOK, m)
	return nil
}
