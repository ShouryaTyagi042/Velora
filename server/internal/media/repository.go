package media

import "context"

// Repository is declared here, by its consumers, not by its implementations.
// Any type with these methods satisfies it; there is no "implements".
type Repository interface {
	// List returns every item, sorted by title.
	List(ctx context.Context) ([]Media, error)
	// Get returns the item with the given id, or an error wrapping ErrNotFound.
	Get(ctx context.Context, id string) (Media, error)
}
