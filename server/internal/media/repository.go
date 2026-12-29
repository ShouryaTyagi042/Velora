package media

import (
	"context"
	"time"
)

// ListFilter narrows List. The zero value means "everything".
type ListFilter struct {
	Kind  Kind   // "" = any kind
	Actor string // "" = any actor; matches an actor name exactly, folder or manual
	Query string // "" = no search; otherwise a case-insensitive substring of the title

	Sort  Sort    // SortTitle (default) or SortRecent
	Limit int     // 0 = no limit
	After *Cursor // keyset pagination: items strictly after this one in Sort order
}

// Sort orders a list.
type Sort string

const (
	SortTitle  Sort = "title"  // lower(title), id ascending
	SortRecent Sort = "recent" // added_at, id descending
)

// Cursor is the position of the last item of a page. Keyset pagination: "after (title, id)"
// is an index seek however deep the page, where OFFSET n reads and throws away n rows.
type Cursor struct {
	Title   string    `json:"t,omitempty"`
	AddedAt time.Time `json:"a,omitempty"`
	ID      string    `json:"i"`
}

// CursorAfter is the cursor that continues a list after m.
func CursorAfter(m Media) Cursor {
	return Cursor{Title: m.Title, AddedAt: m.AddedAt, ID: m.ID}
}

// Repository is declared here, by its consumers, not by its implementations.
// Any type with these methods satisfies it; there is no "implements".
//
// Every method is scoped to one owner (a user id, ADR 016): another user's items don't exist
// as far as the caller can tell (ErrNotFound, never a "forbidden" that confirms the id).
// Items marked missing (not seen by the latest scan) are invisible to every method.
type Repository interface {
	// List returns the owner's matching items, sorted by title.
	List(ctx context.Context, owner int64, f ListFilter) ([]Media, error)
	// Get returns the owner's item with the given id, or an error wrapping ErrNotFound.
	Get(ctx context.Context, owner int64, id string) (Media, error)

	// ListActors returns every actor with at least one of the owner's visible videos, by name.
	ListActors(ctx context.Context, owner int64) ([]ActorCount, error)
	// AddActor links a manual actor to a video. Idempotent. ErrNotFound, ErrNotVideo.
	AddActor(ctx context.Context, owner int64, mediaID, name string) (Media, error)
	// RemoveActor unlinks a manual actor. ErrNotFound (no item or no link), ErrFolderActor.
	RemoveActor(ctx context.Context, owner int64, mediaID, name string) error
}

// Syncer is what a scan writes to, one owner at a time. Sync upserts every found item (keyed
// on Fingerprint) as the owner's, re-syncs only folder actor links (manual links are the
// user's), and marks the owner's items not seen since seenAt as missing — never deleting them
// (ADR 004). Other owners' items are untouched.
type Syncer interface {
	Sync(ctx context.Context, owner int64, found []Media, seenAt time.Time) (SyncStats, error)
}
