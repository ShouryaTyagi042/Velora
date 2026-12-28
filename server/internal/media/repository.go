package media

import "context"

// ListFilter narrows List. The zero value means "everything".
type ListFilter struct {
	Kind  Kind   // "" = any kind
	Actor string // "" = any actor; matches an actor name exactly
}

// Repository is declared here, by its consumers, not by its implementations.
// Any type with these methods satisfies it; there is no "implements".
type Repository interface {
	// List returns the matching items, sorted by title.
	List(ctx context.Context, f ListFilter) ([]Media, error)
	// Get returns the item with the given id, or an error wrapping ErrNotFound.
	Get(ctx context.Context, id string) (Media, error)
}
