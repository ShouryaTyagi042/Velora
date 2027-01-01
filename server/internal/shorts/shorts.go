// Package shorts decides what a short is: which 30-second moments of a film become clips, and
// which run of pages a comic short shows for a given feed session.
package shorts

import (
	"crypto/sha256"
	"encoding/binary"
)

const (
	DefaultClips      = 3
	DefaultClipMs     = 30_000
	DefaultComicPages = 15
	wholeFileUnderMs  = 60_000 // a video this short is one clip: itself
	// Where the first clip starts, in percent of the video. An episode's opening song runs to
	// about 2–3 minutes in, past 10% of a 24-minute episode.
	filmFromPct  = 10
	animeFromPct = 15
	clipsToPct   = 85
)

// Clip is one planned clip of a video.
type Clip struct {
	N          int
	StartMs    int64
	DurationMs int64
}

// ClipStarts plans k clips of clipMs, spread evenly from 10% to 85% of the film — past cold
// opens and logos, before the credits. An anime episode starts at 15% instead, past its opening.
// Deterministic: the same file always gets the same clips, so regeneration is idempotent.
// Short videos get one clip covering the whole file.
func ClipStarts(durationMs int64, k int, clipMs int64, anime bool) []Clip {
	if durationMs <= 0 {
		return nil
	}
	if durationMs <= wholeFileUnderMs || durationMs <= clipMs {
		return []Clip{{N: 0, StartMs: 0, DurationMs: durationMs}}
	}
	if k < 1 {
		k = 1
	}
	from := int64(filmFromPct)
	if anime {
		from = animeFromPct
	}
	lo, hi := durationMs*from/100, durationMs*clipsToPct/100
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

// ComicPages picks the pages (1-based, in order) of a comic short, as a film's clips are picked:
// three runs of consecutive pages, from the start, the middle and the end, the middle run twice
// as long as each of the others. The start run opens after the cover; the end run stops at 90%,
// before the back matter; the middle run sits between 40% and 60%, moved by the seed so each
// session shows a different part. A comic of n pages or fewer is shown whole.
func ComicPages(seed, mediaID string, pageCount, n int) []int {
	if pageCount <= 0 {
		return nil
	}
	if n <= 0 {
		n = DefaultComicPages
	}
	if pageCount <= n {
		return pageRun(1, pageCount)
	}
	s, e := n/4, n/4
	m := n - s - e
	endLast := clampInt((pageCount*9+5)/10, s+1+m+e, pageCount)
	// The middle run's centre, 40% to 60% of the way through.
	centre := pageCount * (40 + int(Hash(seed, "comic:"+mediaID)%21)) / 100
	midFirst := clampInt(centre-m/2, s+2, endLast-e-m+1)
	pages := pageRun(2, s)
	pages = append(pages, pageRun(midFirst, m)...)
	return append(pages, pageRun(endLast-e+1, e)...)
}

func pageRun(first, n int) []int {
	p := make([]int, n)
	for i := range p {
		p[i] = first + i
	}
	return p
}

func clampInt(v, lo, hi int) int { return max(lo, min(v, hi)) }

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
