package api

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"strconv"
	"strings"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/shorts"
)

// ShortsStore is what the shorts endpoints read.
type ShortsStore interface {
	ShortsFeed(ctx context.Context, owner int64, kind media.Kind, seed string, after *shorts.FeedCursor, limit int) ([]shorts.FeedItem, error)
	ActorClips(ctx context.Context, owner int64, anime bool, perActor int) ([]shorts.ActorClip, error)
	ShortClip(ctx context.Context, owner int64, mediaID string, n int) (path, version string, err error)
}

type shortsHandlers struct {
	store ShortsStore
	cache Files
}

type shortItem struct {
	Kind         string    `json:"kind"`
	MediaID      string    `json:"mediaId"`
	Title        string    `json:"title"`
	Version      string    `json:"version"`
	ThumbnailURL string    `json:"thumbnailUrl"`
	ClipURL      string    `json:"clipUrl,omitempty"`
	Clips        []clipRef `json:"clips,omitempty"` // all of the film's clips, clipUrl among them, in order
	N            int       `json:"n,omitempty"`
	StartMs      int64     `json:"startMs,omitempty"`
	DurationMs   int64     `json:"durationMs,omitempty"`
	StartPage    int       `json:"startPage,omitempty"`
	Pages        []int     `json:"pages,omitempty"` // the page each of pageUrls is, in order
	PageCount    int       `json:"pageCount,omitempty"`
	PageURLs     []string  `json:"pageUrls,omitempty"`
	Actors       []string  `json:"actors,omitempty"`
	Favorite     bool      `json:"favorite,omitempty"`
	WatchLater   bool      `json:"watchLater,omitempty"`
	Anime        bool      `json:"anime,omitempty"`
}

// clipRef is one of a film's clips: where it is, and where in the film it starts.
type clipRef struct {
	URL        string `json:"url"`
	StartMs    int64  `json:"startMs"`
	DurationMs int64  `json:"durationMs"`
}

type shortsResponse struct {
	Seed       string      `json:"seed"`
	Items      []shortItem `json:"items"`
	NextCursor string      `json:"nextCursor,omitempty"`
}

func newSeed() string {
	var b [8]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

// feed returns the next page of a seeded shorts feed. A request without a seed starts a new
// session (the seed comes back in the response); the cursor continues one.
func (h *shortsHandlers) feed(w http.ResponseWriter, r *http.Request) error {
	q := r.URL.Query()
	seed := q.Get("seed")
	if seed == "" {
		seed = newSeed()
	}
	if len(seed) > 64 {
		return validation("seed must be at most 64 characters")
	}
	limit := 20
	if v := q.Get("limit"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 50 {
			return validation("limit must be 1-50")
		}
		limit = n
	}
	kind, err := askedKind(q)
	if err != nil {
		return err
	}
	var after *shorts.FeedCursor
	if v := q.Get("cursor"); v != "" {
		b, err := base64.RawURLEncoding.DecodeString(v)
		var c shorts.FeedCursor
		if err != nil || json.Unmarshal(b, &c) != nil || c.Key == "" || c.ID == "" {
			return validation("cursor is malformed")
		}
		after = &c
	}
	items, err := h.store.ShortsFeed(r.Context(), userID(r), kind, seed, after, limit+1)
	if errors.Is(err, media.ErrNotFound) {
		return validation("cursor is malformed")
	}
	if err != nil {
		return err
	}
	resp := shortsResponse{Seed: seed, Items: []shortItem{}}
	if len(items) > limit {
		last := items[limit-1]
		b, _ := json.Marshal(shorts.FeedCursor{Key: last.Key, ID: last.MediaID})
		resp.NextCursor = base64.RawURLEncoding.EncodeToString(b)
		items = items[:limit]
	}
	for _, it := range items {
		si := shortItem{Kind: it.Kind, MediaID: it.MediaID, Title: it.Title, Version: it.Version,
			Actors: it.Actors, Favorite: it.Favorite, WatchLater: it.WatchLater, Anime: it.Anime,
			ThumbnailURL: fmt.Sprintf("/api/media/%s/thumbnail?v=%s", it.MediaID, it.Version)}
		if it.Kind == "comic" {
			si.Pages = shorts.ComicPages(seed, it.MediaID, it.PageCount, shorts.DefaultComicPages)
			if len(si.Pages) == 0 {
				continue
			}
			si.StartPage, si.PageCount = si.Pages[0], len(si.Pages)
			for _, p := range si.Pages {
				si.PageURLs = append(si.PageURLs, fmt.Sprintf("/api/media/%s/pages/%d?v=%s", it.MediaID, p, it.Version))
			}
		} else {
			if len(it.Clips) == 0 {
				continue
			}
			c := it.Clips[shorts.PickClip(seed, it.MediaID, len(it.Clips))]
			si.N, si.StartMs, si.DurationMs = c.N, c.StartMs, c.DurationMs
			si.ClipURL = clipURL(it.MediaID, c.N, it.Version)
			for _, o := range it.Clips {
				si.Clips = append(si.Clips, clipRef{URL: clipURL(it.MediaID, o.N, it.Version), StartMs: o.StartMs, DurationMs: o.DurationMs})
			}
		}
		resp.Items = append(resp.Items, si)
	}
	w.Header().Set("Cache-Control", "private, no-store")
	respondJSON(w, http.StatusOK, resp)
	return nil
}

func clipURL(id string, n int, version string) string {
	return fmt.Sprintf("/api/shorts/%s/%d.mp4?v=%s", id, n, version)
}

// clipsPerActor is how many of an actor's films their card on Home rotates through.
const clipsPerActor = 6

type actorClips struct {
	Name     string   `json:"name"`
	ClipURLs []string `json:"clipUrls"`
}

// actors returns, for everyone who has any (or every series, with kind=anime), clips from a few of their films, picked anew each time.
func (h *shortsHandlers) actors(w http.ResponseWriter, r *http.Request) error {
	kind, err := askedKind(r.URL.Query())
	if err != nil {
		return err
	}
	clips, err := h.store.ActorClips(r.Context(), userID(r), kind == media.KindAnime, clipsPerActor)
	if err != nil {
		return err
	}
	items := []actorClips{}
	for _, c := range clips { // grouped by name
		if n := len(items); n == 0 || items[n-1].Name != c.Name {
			items = append(items, actorClips{Name: c.Name})
		}
		last := &items[len(items)-1]
		last.ClipURLs = append(last.ClipURLs, clipURL(c.MediaID, c.N, c.Version))
	}
	w.Header().Set("Cache-Control", "private, no-store")
	respondJSON(w, http.StatusOK, map[string]any{"items": items})
	return nil
}

// clip serves /api/shorts/{id}/{n}.mp4 from the cache, with ranges, immutable under ?v=.
func (h *shortsHandlers) clip(w http.ResponseWriter, r *http.Request) error {
	name, ok := strings.CutSuffix(r.PathValue("file"), ".mp4")
	n, err := strconv.Atoi(name)
	if !ok || err != nil || n < 0 {
		return notFound("no such clip")
	}
	rel, version, err := h.store.ShortClip(r.Context(), userID(r), r.PathValue("id"), n)
	if err != nil {
		return err
	}
	f, err := h.cache.Open(rel)
	if errors.Is(err, fs.ErrNotExist) {
		return notFound("clip file is gone; it will be regenerated")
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
	cacheFor(w, r, version)
	http.ServeContent(w, r, "", info.ModTime(), f)
	return nil
}
