// Package memstore is an in-memory media.Repository and media.Syncer, used as the test
// double. Manual actors added here die with the process: they are durable only in Postgres.
package memstore

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

type entry struct {
	m        media.Media
	lastSeen time.Time
	missing  bool
}

// Store is safe for concurrent use: handlers read while a scan writes.
type Store struct {
	mu    sync.RWMutex
	items map[string]*entry // by ID (= Fingerprint here)
}

// DefaultOwner owns seeded items that name no owner: the user the API assumes when auth is off.
const DefaultOwner = 1

// New returns a Store holding a copy of items, all visible. Items without an OwnerID belong
// to DefaultOwner.
func New(items ...media.Media) *Store {
	s := &Store{items: make(map[string]*entry, len(items))}
	for _, m := range items {
		if m.ID == "" {
			m.ID = m.Fingerprint
		}
		if m.OwnerID == 0 {
			m.OwnerID = DefaultOwner
		}
		s.items[m.ID] = &entry{m: m}
	}
	return s
}

func clone(m media.Media) media.Media {
	m.Actors = slices.Clone(m.Actors)
	if m.Comic != nil {
		c := *m.Comic
		c.Pages = slices.Clone(c.Pages)
		m.Comic = &c
	}
	return m
}

// List returns the items matching f in a new slice sorted by title (case-insensitive), then id.
func (s *Store) List(ctx context.Context, owner int64, f media.ListFilter) ([]media.Media, error) {
	s.mu.RLock()
	out := make([]media.Media, 0, len(s.items))
	for _, e := range s.items {
		if e.missing || e.m.OwnerID != owner || (f.Kind != "" && e.m.Kind != f.Kind) || (f.Actor != "" && !e.m.HasActor(f.Actor)) {
			continue
		}
		if f.Query != "" && !strings.Contains(strings.ToLower(e.m.Title), strings.ToLower(f.Query)) {
			continue
		}
		out = append(out, clone(e.m))
	}
	s.mu.RUnlock()

	order := func(a, b media.Media) int {
		return cmp.Or(cmp.Compare(strings.ToLower(a.Title), strings.ToLower(b.Title)), cmp.Compare(a.ID, b.ID))
	}
	if f.Sort == media.SortRecent {
		order = func(a, b media.Media) int {
			return cmp.Or(b.AddedAt.Compare(a.AddedAt), cmp.Compare(b.ID, a.ID))
		}
	}
	slices.SortFunc(out, order)
	if f.After != nil {
		pivot := media.Media{Title: f.After.Title, AddedAt: f.After.AddedAt, ID: f.After.ID}
		i := 0
		for i < len(out) && order(out[i], pivot) <= 0 {
			i++
		}
		out = out[i:]
	}
	if f.Limit > 0 && len(out) > f.Limit {
		out = out[:f.Limit]
	}
	return out, nil
}

func (s *Store) get(owner int64, id string) (*entry, error) {
	e, ok := s.items[id]
	if !ok || e.missing || e.m.OwnerID != owner {
		return nil, fmt.Errorf("memstore: get %q: %w", id, media.ErrNotFound)
	}
	return e, nil
}

// Get returns the item with id, or an error wrapping media.ErrNotFound.
func (s *Store) Get(ctx context.Context, owner int64, id string) (media.Media, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	e, err := s.get(owner, id)
	if err != nil {
		return media.Media{}, err
	}
	return clone(e.m), nil
}

// Sync upserts found by Fingerprint as owner's, keeps each item's AddedAt and manual actors,
// and marks the owner's items not seen since seenAt as missing. One write lock: readers see
// before or after.
func (s *Store) Sync(ctx context.Context, owner int64, found []media.Media, seenAt time.Time) (media.SyncStats, error) {
	var st media.SyncStats
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, m := range found {
		m = clone(m)
		m.ID = m.Fingerprint
		m.OwnerID = owner
		if old, ok := s.items[m.ID]; ok {
			m.AddedAt = old.m.AddedAt
			for _, a := range old.m.Actors {
				if a.Source == media.ActorManual && !m.HasActor(a.Name) {
					m.Actors = append(m.Actors, a)
				}
			}
		} else if m.AddedAt.IsZero() {
			m.AddedAt = seenAt.UTC()
		}
		s.items[m.ID] = &entry{m: m, lastSeen: seenAt}
		if m.Kind == media.KindVideo {
			st.Videos++
		} else {
			st.Comics++
		}
	}
	for _, e := range s.items {
		if e.m.OwnerID == owner && !e.missing && e.lastSeen.Before(seenAt) {
			e.missing = true
			st.Missing++
		}
	}
	return st, nil
}

// ListActors counts visible videos per actor, by name.
func (s *Store) ListActors(ctx context.Context, owner int64) ([]media.ActorCount, error) {
	s.mu.RLock()
	counts := map[string]int{}
	for _, e := range s.items {
		if e.missing || e.m.OwnerID != owner {
			continue
		}
		for _, a := range e.m.Actors {
			counts[a.Name]++
		}
	}
	s.mu.RUnlock()
	out := make([]media.ActorCount, 0, len(counts))
	for name, n := range counts {
		out = append(out, media.ActorCount{Name: name, VideoCount: n})
	}
	slices.SortFunc(out, func(a, b media.ActorCount) int { return cmp.Compare(a.Name, b.Name) })
	return out, nil
}

// AddActor links a manual actor to a video; a no-op if it already has that actor.
func (s *Store) AddActor(ctx context.Context, owner int64, id, name string) (media.Media, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.get(owner, id)
	if err != nil {
		return media.Media{}, err
	}
	if e.m.Kind != media.KindVideo {
		return media.Media{}, media.ErrNotVideo
	}
	if !e.m.HasActor(name) {
		e.m.Actors = append(e.m.Actors, media.ActorTag{Name: name, Source: media.ActorManual})
	}
	return clone(e.m), nil
}

// RemoveActor unlinks a manual actor.
func (s *Store) RemoveActor(ctx context.Context, owner int64, id, name string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.get(owner, id)
	if err != nil {
		return err
	}
	for i, a := range e.m.Actors {
		if a.Name != name {
			continue
		}
		if a.Source == media.ActorFromFolder {
			return media.ErrFolderActor
		}
		e.m.Actors = slices.Delete(e.m.Actors, i, i+1)
		return nil
	}
	return fmt.Errorf("memstore: %q has no actor %q: %w", id, name, media.ErrNotFound)
}
