// Package shorts decides what a short is: which 30-second moments of a film become clips, and
// which run of pages a comic short shows for a given feed session.
package shorts

import (
	"crypto/sha256"
	"encoding/binary"
)

const (
	DefaultClips     = 3
	DefaultClipMs    = 30_000
	DefaultComicRun  = 6
	wholeFileUnderMs = 60_000 // a video this short is one clip: itself
)

// Clip is one planned clip of a video.
type Clip struct {
	N          int
	StartMs    int64
	DurationMs int64
}

// ClipStarts plans k clips of clipMs, spread evenly from 10% to 85% of the film — past cold
// opens and logos, before the credits. Deterministic: the same file always gets the same clips,
// so regeneration is idempotent. Short videos get one clip covering the whole file.
func ClipStarts(durationMs int64, k int, clipMs int64) []Clip {
	if durationMs <= 0 {
		return nil
	}
	if durationMs <= wholeFileUnderMs || durationMs <= clipMs {
		return []Clip{{N: 0, StartMs: 0, DurationMs: durationMs}}
	}
	if k < 1 {
		k = 1
	}
	lo, hi := durationMs*10/100, durationMs*85/100
	hi = min(hi, durationMs-clipMs) // the last clip must fit
	if hi < lo {
		lo = max(0, hi)
	}
	clips := make([]Clip, k)
	for i := range k {
		start := lo
		if k > 1 {
			start = lo + (hi-lo)*int64(i)/int64(k-1)
		}
		clips[i] = Clip{N: i, StartMs: start, DurationMs: clipMs}
	}
	return clips
}

// Hash is a stable 64-bit hash of seed and id: the same session always makes the same choices.
func Hash(seed, id string) uint64 {
	sum := sha256.Sum256([]byte(seed + "\x00" + id))
	return binary.BigEndian.Uint64(sum[:8])
}

// PickClip chooses which of a video's clips this session shows.
func PickClip(seed, mediaID string, clips int) int {
	if clips <= 1 {
		return 0
	}
	return int(Hash(seed, mediaID) % uint64(clips))
}

// ComicRun picks the first page (1-based) and length of a comic short: `run` consecutive pages
// from a seeded position, skipping the cover when the comic is long enough to.
func ComicRun(seed, mediaID string, pageCount, run int) (start, length int) {
	if pageCount <= 0 {
		return 0, 0
	}
	if run <= 0 {
		run = DefaultComicRun
	}
	if pageCount <= run {
		return 1, pageCount
	}
	first := 2 // skip the cover
	last := pageCount - run + 1
	if last < first {
		return 1, run
	}
	return first + int(Hash(seed, "comic:"+mediaID)%uint64(last-first+1)), run
}

// FeedItem is one candidate for the feed: a video with its generated clips, or a comic.
type FeedItem struct {
	MediaID              string
	Kind                 string // "video" | "comic"
	Title                string
	Version              string
	PageCount            int    // comics
	Clips                []Clip // videos
	Actors               []string
	Favorite, WatchLater bool
	Anime                bool
	Key                  string // the seeded sort key (for the cursor)
}

// FeedCursor continues a feed after the item with this key and id.
type FeedCursor struct {
	Key string `json:"k"`
	ID  string `json:"i"`
}

// ActorClip is one clip of one of an actor's films.
type ActorClip struct {
	Name    string
	MediaID string
	Version string
	N       int
}

// Generated is a clip whose file now exists in the cache.
type Generated struct {
	Clip
	Path string // relative to the cache dir
}
