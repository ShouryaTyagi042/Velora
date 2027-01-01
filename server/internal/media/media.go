// Package media holds Velora's domain types. It knows nothing about HTTP or storage.
package media

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Kind discriminates what a Media item is and how it is consumed.
type Kind string

const (
	KindVideo Kind = "video" // one file, streamed by byte ranges
	KindComic Kind = "comic" // a folder of page images
)

// Valid reports whether k is a known kind.
func (k Kind) Valid() bool {
	return k == KindVideo || k == KindComic
}

// KindAnime is for asking, never on an item: videos from the anime folder. They are videos in every
// other way (Media.Kind is KindVideo, Media.Anime is set). Asked for KindVideo, a list leaves them out.
const KindAnime Kind = "anime"

// AllVideo is for asking too: videos and anime alike.
const AllVideo Kind = "video,anime"

// Askable reports whether k is a kind lists can be narrowed to.
func (k Kind) Askable() bool { return k.Valid() || k == KindAnime || k == AllVideo }

// Holds reports whether an item is of the kind asked for; "" is any.
func (k Kind) Holds(m Media) bool {
	switch k {
	case "":
		return true
	case KindAnime:
		return m.Anime
	case AllVideo:
		return m.Kind == KindVideo
	default:
		return m.Kind == k && !m.Anime
	}
}

// ActorSource says who owns an actor link (ADR 013).
type ActorSource string

const (
	ActorFromFolder ActorSource = "folder" // from movies/<actor>/ or anime/<series>/; owned by the scanner
	ActorManual     ActorSource = "manual" // added in the app; owned by the user
)

// ActorTag is one actor on a video. An object, not a string, so the client can tell
// a removable (manual) tag from a folder one.
type ActorTag struct {
	Name   string      `json:"name"`
	Source ActorSource `json:"source"`
}

// ComicMeta is set by the scanner for comics.
type ComicMeta struct {
	PageCount int      `json:"pageCount"`
	Pages     []string `json:"-"` // natural-sorted page filenames; clients address pages by number
}

// VideoMeta comes from ffprobe; nil until extraction has run.
type VideoMeta struct {
	DurationMs   int64   `json:"durationMs"`
	Width        int     `json:"width"`
	Height       int     `json:"height"`
	Codec        string  `json:"codec"`
	FPS          float64 `json:"fps"`
	HasThumbnail bool    `json:"hasThumbnail"`
	ThumbPath    string  `json:"-"` // relative to the cache dir
	HasPreview   bool    `json:"hasPreview"`
	PreviewPath  string  `json:"-"`         // relative to the cache dir
	ClipCount    int     `json:"clipCount"` // shorts cut from the current file, numbered from 0

	Storyboard     *Storyboard `json:"storyboard,omitempty"` // seek-bar thumbnails; nil until generated
	StoryboardPath string      `json:"-"`                    // relative to the cache dir
}

// Storyboard is the layout of a video's sheet of seek thumbnails: tiles left to right, top to
// bottom. Tile i shows the film between i*IntervalMs and (i+1)*IntervalMs.
type Storyboard struct {
	IntervalMs int64 `json:"intervalMs"`
	Count      int   `json:"count"`
	Columns    int   `json:"columns"`
	Rows       int   `json:"rows"`
	TileWidth  int   `json:"tileWidth"`
	TileHeight int   `json:"tileHeight"`
}

// PendingVideo is a video whose metadata is missing or older than its file.
type PendingVideo struct {
	ID          string
	Fingerprint string
	RelPath     string
	ModTime     time.Time
	DurationMs  int64 // known for derived-artifact stages (previews, shorts), 0 for extraction
	Anime       bool  // an episode: its clips start later, past the opening (derived stages only)
}

// Media is one item in the library. It is flat on purpose (ADR 002): kind-specific
// metadata hangs off it as optional pointers, nil for the other kind.
type Media struct {
	ID          string `json:"id"` // the store's id; opaque to clients
	Fingerprint string `json:"-"`  // identity across scans: IDFor(RelPath) today (ADR 004)
	// OwnerID is the account the item belongs to: the user whose folder it was found in
	// (<library>/<username>/…, ADR 016). Never sent; every read is already scoped to it.
	OwnerID   int64     `json:"-"`
	Title     string    `json:"title"`
	Kind      Kind      `json:"kind"`
	RelPath   string    `json:"-"` // slash-separated, relative to the library root (starts with the owner's folder); never sent
	MimeType  string    `json:"mimeType,omitempty"`
	SizeBytes int64     `json:"sizeBytes"`
	ModTime   time.Time `json:"modTime"`
	AddedAt   time.Time `json:"addedAt"`
	// Anime: a video from the anime folder. Its Actors are the series it belongs to.
	Anime  bool       `json:"anime,omitempty"`
	Actors []ActorTag `json:"actors,omitempty"`
	Comic  *ComicMeta `json:"comic,omitempty"`
	Video  *VideoMeta `json:"video,omitempty"`
	// Tags are the owner's own categories, by name.
	Tags []string `json:"tags,omitempty"`
	// Favorite and WatchLater: on the owner's lists of those names.
	Favorite   bool      `json:"favorite,omitempty"`
	WatchLater bool      `json:"watchLater,omitempty"`
	Progress   *Progress `json:"progress,omitempty"` // the requesting user's; set by the API layer
	// Unreadable: ffprobe failed on every attempt for this version of the file (corrupt or an
	// unsupported container). The app says so instead of "preparing" forever.
	Unreadable bool `json:"unreadable,omitempty"`
	// BinnedAt is when the owner moved it to the bin; nil everywhere but in the bin.
	BinnedAt *time.Time `json:"binnedAt,omitempty"`
	// PlayedAt is the owner's last watch or read. Set only by a list sorted by SortPlayed, whose
	// cursor needs it; zero when never played. Clients read progress.updatedAt instead.
	PlayedAt time.Time `json:"-"`
	// SavedAt is when it was put on the list being listed. Set only by SortSaved, like PlayedAt.
	SavedAt time.Time `json:"-"`
}

// Progress is where one user is in one item (package progress has the rules and the store).
type Progress struct {
	MediaID    string    `json:"-"`
	Kind       Kind      `json:"-"`
	PositionMs int64     `json:"positionMs,omitempty"` // videos
	DurationMs int64     `json:"durationMs,omitempty"` // videos
	Page       int       `json:"page,omitempty"`       // comics, 1-based
	PageCount  int       `json:"pageCount,omitempty"`  // comics
	Completed  bool      `json:"completed"`
	UpdatedAt  time.Time `json:"updatedAt"`
}

// Version changes whenever the item's source file (a comic: its newest page) changes. Clients
// put it in ?v= on thumbnail, page and preview URLs, which are then cacheable forever.
func (m Media) Version() string {
	return strconv.FormatInt(m.ModTime.UnixMilli(), 10)
}

// MarshalJSON adds the computed "version" field, so every response carries it.
func (m Media) MarshalJSON() ([]byte, error) {
	type plain Media // no methods: no recursion
	return json.Marshal(struct {
		plain
		Version string `json:"version"`
	}{plain(m), m.Version()})
}

// IDFor returns the fingerprint of a library-relative path (ADR 004): the same path always
// gives the same value, across scans and restarts. Stores key their upserts on it.
func IDFor(relPath string) string {
	sum := sha256.Sum256([]byte(relPath))
	return hex.EncodeToString(sum[:8])
}

// SortTitle is what lists sorted by title compare. Numbers count as numbers ("Part 2" before
// "Part 10"). An episode sorts by its path under the anime folder, so that a series' seasons follow
// each other even when each has its own "01".
func (m Media) SortTitle() string {
	key := m.Title
	if _, rest, ok := strings.Cut("/"+m.RelPath, "/anime/"); ok && m.Anime {
		key = strings.TrimSuffix(rest, path.Ext(rest))
	}
	key = numbers.ReplaceAllStringFunc(strings.ToLower(key), func(n string) string {
		return strings.Repeat("0", max(0, numberWidth-len(n))) + n
	})
	if r := []rune(key); len(r) > maxSortTitle {
		key = string(r[:maxSortTitle]) // an index entry has a limit
	}
	return key
}

var numbers = regexp.MustCompile(`[0-9]+`)

const (
	numberWidth  = 8
	maxSortTitle = 500
)

// HasActor reports whether m carries an actor with exactly this name, whatever its source.
func (m Media) HasActor(name string) bool {
	for _, a := range m.Actors {
		if a.Name == name {
			return true
		}
	}
	return false
}

// ActorCount is one row of GET /api/actors.
type ActorCount struct {
	Name       string `json:"name"`
	VideoCount int    `json:"videoCount"`
	DurationMs int64  `json:"durationMs"` // of all their videos together, as far as it is known
	// AddedAt is when the first of their videos was added.
	AddedAt time.Time `json:"addedAt"`
	// Portrait is the video whose thumbnail stands for this actor; nil until one has a thumbnail.
	Portrait *Portrait `json:"portrait,omitempty"`
	// PortraitChosen: the owner picked it (SetPortrait), rather than the rule below.
	PortraitChosen bool `json:"portraitChosen,omitempty"`
	// Picture is the video whose thumbnail stayed their picture when Portrait was chosen only to play
	// on their page; nil when Portrait is both.
	Picture *Portrait `json:"picture,omitempty"`
	// FaceVersion is set when the owner chose a frame of a video as this actor's picture; it goes in
	// ?v= of GET /api/actors/{name}/face. Portrait then only says which video plays on their page.
	FaceVersion string `json:"faceVersion,omitempty"`
}

// Face is a frame of a video chosen as an actor's picture.
type Face struct {
	MediaID string
	AtMs    int64  // how far into the video
	Path    string // the generated picture, relative to the cache dir
}

// Version changes with the choice, not with the video: the frame was taken when it was chosen.
func (f Face) Version() string { return f.MediaID + "-" + strconv.FormatInt(f.AtMs, 10) }

// TagCount is one row of GET /api/tags.
type TagCount struct {
	Name  string `json:"name"`
	Count int    `json:"count"` // visible videos and comics
	// Cover is the video the owner chose (SetTagCover), or else the newest of them that has a picture.
	Cover       *Portrait `json:"cover,omitempty"`
	CoverChosen bool      `json:"coverChosen,omitempty"`
}

// SavedList is one of the owner's two lists of things to come back to.
type SavedList string

const (
	Favorites  SavedList = "favorites"
	WatchLater SavedList = "watch-later"
)

// Valid reports whether l is a known list.
func (l SavedList) Valid() bool { return l == Favorites || l == WatchLater }

// HasTag reports whether m carries the tag, whatever its case.
func (m Media) HasTag(name string) bool {
	return slices.ContainsFunc(m.Tags, func(t string) bool { return strings.EqualFold(t, name) })
}

// Portrait points at an item's existing thumbnail: there are no pictures of actors as such.
// Unless the owner chose one, stores choose the video with the fewest actors (so it shows this person, not a co-star), then
// the one added first (so the face doesn't change with every new film).
type Portrait struct {
	MediaID string `json:"mediaId"`
	Version string `json:"version"`
}

// SyncStats is what one Sync changed.
type SyncStats struct {
	Videos, Comics int // upserted
	Missing        int // newly marked missing
}

var (
	// ErrNotFound: no item (or no such actor link) has the requested id.
	ErrNotFound = errors.New("media: not found")
	// ErrNotVideo: the operation (actors, the bin) only applies to videos.
	ErrNotVideo = errors.New("media: not a video")
	// ErrNoPicture: a video without a thumbnail can't stand for an actor.
	ErrNoPicture = errors.New("media: no thumbnail")
	// ErrFolderActor: the link comes from the folder layout; rename the folder instead.
	ErrFolderActor = errors.New("media: actor comes from the folder")
)

// MaxActorName is the longest actor name accepted, in runes.
const MaxActorName = 100

// MaxTagName is the longest tag accepted, in runes.
const MaxTagName = 40
