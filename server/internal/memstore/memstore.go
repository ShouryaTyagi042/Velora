// Package memstore is an in-memory media.Repository. From M7 it is the test double.
package memstore

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"
	"sync"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Store is safe for concurrent use: handlers read while a scan writes.
type Store struct {
	mu    sync.RWMutex
	items map[string]media.Media
}

// New returns a Store holding a copy of items.
func New(items ...media.Media) *Store {
	s := &Store{items: make(map[string]media.Media, len(items))}
	for _, m := range items {
		s.items[m.ID] = m
	}
	return s
}

// List returns the items matching f in a new slice sorted by title (case-insensitive), then id, so callers can't
// mutate the store and the order is stable.
func (s *Store) List(ctx context.Context, f media.ListFilter) ([]media.Media, error) {
	s.mu.RLock()
	out := make([]media.Media, 0, len(s.items))
	for _, m := range s.items {
		if f.Kind != "" && m.Kind != f.Kind {
			continue
		}
		out = append(out, m)
	}
	s.mu.RUnlock()

	slices.SortFunc(out, func(a, b media.Media) int {
		return cmp.Or(
			cmp.Compare(strings.ToLower(a.Title), strings.ToLower(b.Title)),
			cmp.Compare(a.ID, b.ID),
		)
	})
	return out, nil
}

// Get returns the item with id, or an error wrapping media.ErrNotFound.
func (s *Store) Get(ctx context.Context, id string) (media.Media, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	m, ok := s.items[id]
	if !ok {
		return media.Media{}, fmt.Errorf("memstore: get %q: %w", id, media.ErrNotFound)
	}
	return m, nil
}
