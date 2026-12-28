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
}

// Repository is declared here, by its consumers, not by its implementations.
// Any type with these methods satisfies it; there is no "implements".
// Items marked missing (not seen by the latest scan) are invisible to every method.
type Repository interface {
	// List returns the matching items, sorted by title.
	List(ctx context.Context, f ListFilter) ([]Media, error)
	// Get returns the item with the given id, or an error wrapping ErrNotFound.
	Get(ctx context.Context, id string) (Media, error)

	// ListActors returns every actor with at least one visible video, by name.
	ListActors(ctx context.Context) ([]ActorCount, error)
	// AddActor links a manual actor to a video. Idempotent. ErrNotFound, ErrNotVideo.
	AddActor(ctx context.Context, mediaID, name string) (Media, error)
	// RemoveActor unlinks a manual actor. ErrNotFound (no item or no link), ErrFolderActor.
	RemoveActor(ctx context.Context, mediaID, name string) error
}

// Syncer is what a scan writes to. Sync upserts every found item (keyed on Fingerprint),
// re-syncs only folder actor links (manual links are the user's), and marks items not
// seen since seenAt as missing — never deleting them (ADR 004).
type Syncer interface {
	Sync(ctx context.Context, found []Media, seenAt time.Time) (SyncStats, error)
}
