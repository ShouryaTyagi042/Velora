package media

import (
	"context"
	"time"
)

// ListFilter narrows List. The zero value means "everything".
type ListFilter struct {
	Kind  Kind      // "" = any kind; KindVideo leaves anime out, KindAnime is nothing else
	Actor string    // "" = any actor; matches an actor name exactly, folder or manual
	Query string    // "" = no search; otherwise a case-insensitive substring of the title, an actor's name or a tag
	Tag   string    // "" = any; matches a tag's name, whatever its case
	List  SavedList // "" = everything, not only what is on one of the owner's lists

	Sort Sort // SortTitle (default) or one of the others
	// Reverse turns Sort's order around, the id that breaks ties with it: Z to A, oldest, shortest,
	// longest ago or first saved first. Ignored by SortRandom.
	Reverse bool
	Limit   int     // 0 = no limit
	After   *Cursor // keyset pagination: items strictly after this one in Sort order
}

// Sort orders a list.
type Sort string

const (
	SortTitle    Sort = "title"    // Media.SortTitle, id ascending
	SortRecent   Sort = "recent"   // added_at, id descending
	SortDuration Sort = "duration" // longest first, then id descending; unknown lengths last
	SortPlayed   Sort = "played"   // last watched or read first, then id descending; never played last
	SortRandom   Sort = "random"   // shuffled anew by every call, so it can't be paged: no After
	SortSaved    Sort = "saved"    // last put on f.List first, then id descending; needs f.List
)

// Ascending is the direction s runs in unless reversed: A to Z for titles, newest, longest or
// latest first for the others.
func (s Sort) Ascending() bool { return s == SortTitle || s == "" }

// Cursor is the position of the last item of a page. Keyset pagination: "after (title, id)"
// is an index seek however deep the page, where OFFSET n reads and throws away n rows.
type Cursor struct {
	Title      string    `json:"t,omitempty"`
	AddedAt    time.Time `json:"a,omitzero"`
	DurationMs int64     `json:"d,omitempty"`
	PlayedAt   time.Time `json:"p,omitzero"`
	SavedAt    time.Time `json:"s,omitzero"`
	ID         string    `json:"i"`
}

// CursorAfter is the cursor that continues a list after m.
func CursorAfter(m Media) Cursor {
	c := Cursor{Title: m.SortTitle(), AddedAt: m.AddedAt, PlayedAt: m.PlayedAt, SavedAt: m.SavedAt, ID: m.ID}
	if m.Video != nil {
		c.DurationMs = m.Video.DurationMs
	}
	return c
}

// Repository is declared here, by its consumers, not by its implementations.
// Any type with these methods satisfies it; there is no "implements".
//
// Every method is scoped to one owner (a user id, ADR 016): another user's items don't exist
// as far as the caller can tell (ErrNotFound, never a "forbidden" that confirms the id).
// Items marked missing (not seen by the latest scan) are invisible to every method, and items
// in the bin to every method that isn't about the bin.
type Repository interface {
	// List returns the owner's matching items in f.Sort order.
	List(ctx context.Context, owner int64, f ListFilter) ([]Media, error)
	// Count is how many items List would return without f.Limit and f.After.
	Count(ctx context.Context, owner int64, f ListFilter) (int, error)
	// Get returns the owner's item with the given id, or an error wrapping ErrNotFound.
	Get(ctx context.Context, owner int64, id string) (Media, error)

	// ListActors returns every actor with at least one of the owner's visible videos, by name; or, for
	// anime, every series. A name can be both: each counts only its own videos.
	ListActors(ctx context.Context, owner int64, anime bool) ([]ActorCount, error)
	// AddActor links a manual actor to a video. Idempotent. ErrNotFound, ErrNotVideo.
	AddActor(ctx context.Context, owner int64, mediaID, name string) (Media, error)
	// RemoveActor unlinks a manual actor. ErrNotFound (no item or no link), ErrFolderActor.
	RemoveActor(ctx context.Context, owner int64, mediaID, name string) error

	// SetPortrait makes a video's thumbnail stand for an actor in it; "" goes back to the automatic
	// choice. ErrNotFound (no such actor, or not in that video), ErrNotVideo, ErrNoPicture.
	// With keepPicture it only plays on their page, and the thumbnail that stood for them still does.
	SetPortrait(ctx context.Context, owner int64, actor, mediaID string, keepPicture bool) error

	// SetFace makes a frame of a video the picture of an actor in it. ErrNotFound (no such actor, or
	// not in that video), ErrNotVideo.
	SetFace(ctx context.Context, owner int64, actor string, f Face) error
	// ClearFace goes back to the portrait. Idempotent. ErrNotFound (no such actor).
	ClearFace(ctx context.Context, owner int64, actor string) error
	// Face is an actor's chosen frame, or ErrNotFound: also while its video is in the bin, missing or
	// no longer has the actor.
	Face(ctx context.Context, owner int64, actor string) (Face, error)

	// SetSaved puts an item on one of the owner's lists or takes it off. Idempotent: what is on it
	// already keeps its place. ErrNotFound.
	SetSaved(ctx context.Context, owner int64, mediaID string, list SavedList, on bool) error

	// ListTags returns every tag with at least one of the owner's visible items, by name.
	ListTags(ctx context.Context, owner int64) ([]TagCount, error)
	// AddTag tags an item, with the owner's existing tag if there is one of that name in any case.
	// Idempotent. ErrNotFound.
	AddTag(ctx context.Context, owner int64, mediaID, name string) (Media, error)
	// RemoveTag takes a tag off an item; a tag on nothing is gone. ErrNotFound (no item or not on it).
	RemoveTag(ctx context.Context, owner int64, mediaID, name string) error

	// SetTagCover makes a video stand for a tag it has; "" goes back to the newest item. ErrNotFound (no
	// such tag, or not on that video), ErrNotVideo, ErrNoPicture.
	SetTagCover(ctx context.Context, owner int64, tag, mediaID string) error

	// MoveToBin hides a video until it is restored or purged. Idempotent. ErrNotFound, ErrNotVideo.
	MoveToBin(ctx context.Context, owner int64, mediaID string) error
	// Restore takes a video back out of the bin. Idempotent. ErrNotFound, ErrNotVideo.
	Restore(ctx context.Context, owner int64, mediaID string) error
	// ListBin returns the owner's binned videos, most recently binned first.
	ListBin(ctx context.Context, owner int64) ([]Media, error)
	// GetBinned is Get for an item in the bin.
	GetBinned(ctx context.Context, owner int64, mediaID string) (Media, error)
}

// Purger deletes for good.
type Purger interface {
	// Purge deletes a binned item: remove is called with its library path, and unless that
	// succeeds nothing changes. It returns the item's generated files (cache paths), now
	// unreferenced. ErrNotFound if the item isn't in the owner's bin.
	Purge(ctx context.Context, owner int64, mediaID string, remove func(relPath string) error) ([]string, error)
}

// Syncer is what a scan writes to, one owner at a time. Sync upserts every found item (keyed
// on Fingerprint) as the owner's, re-syncs only folder actor links (manual links are the
// user's), and marks the owner's items not seen since seenAt as missing — never deleting them
// (ADR 004). Other owners' items are untouched.
type Syncer interface {
	Sync(ctx context.Context, owner int64, found []Media, seenAt time.Time) (SyncStats, error)
}
