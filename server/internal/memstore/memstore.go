// Package memstore is an in-memory media.Repository and media.Syncer, used as the test
// double. Manual actors added here die with the process: they are durable only in Postgres.
package memstore

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"math/rand/v2"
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
	// saved is when it was put on each list it is on.
	saved map[media.SavedList]time.Time
}

func (e *entry) binned() bool { return e.m.BinnedAt != nil }

// Store is safe for concurrent use: handlers read while a scan writes.
type Store struct {
	mu    sync.RWMutex
	items map[string]*entry // by ID (= Fingerprint here)
	// played is the progress store to ask for SortPlayed; set by NewProgress.
	played *Progress
	// portraits is the chosen video per owner and actor.
	portraits map[portraitKey]string
	// pictures is the video whose thumbnail stayed the picture when a portrait was chosen.
	pictures map[portraitKey]string
	faces    map[portraitKey]media.Face
	// tagCovers is the chosen video per owner and lower-case tag.
	tagCovers map[portraitKey]string
}

type portraitKey struct {
	owner int64
	actor string
}

// DefaultOwner owns seeded items that name no owner: the user the API assumes when auth is off.
const DefaultOwner = 1

// New returns a Store holding a copy of items, all visible. Items without an OwnerID belong
// to DefaultOwner.
func New(items ...media.Media) *Store {
	s := &Store{items: make(map[string]*entry, len(items)), portraits: map[portraitKey]string{}, pictures: map[portraitKey]string{}, faces: map[portraitKey]media.Face{},
		tagCovers: map[portraitKey]string{}}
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
	m.Tags = slices.Clone(m.Tags)
	if m.Comic != nil {
		c := *m.Comic
		c.Pages = slices.Clone(c.Pages)
		m.Comic = &c
	}
	return m
}

func matches(m media.Media, f media.ListFilter) bool {
	if !f.Kind.Holds(m) || (f.Actor != "" && !m.HasActor(f.Actor)) || (f.Tag != "" && !m.HasTag(f.Tag)) {
		return false
	}
	q := strings.ToLower(f.Query)
	return strings.Contains(strings.ToLower(m.Title), q) || slices.ContainsFunc(m.Actors, func(a media.ActorTag) bool {
		return strings.Contains(strings.ToLower(a.Name), q)
	}) || slices.ContainsFunc(m.Tags, func(t string) bool { return strings.Contains(strings.ToLower(t), q) })
}

// Count returns how many items match f.
func (s *Store) Count(ctx context.Context, owner int64, f media.ListFilter) (int, error) {
	f.Limit, f.After = 0, nil
	all, err := s.List(ctx, owner, f)
	return len(all), err
}

func lengthOf(m media.Media) int64 {
	if m.Video == nil {
		return 0
	}
	return m.Video.DurationMs
}

// List returns the items matching f in a new slice, in f.Sort order.
func (s *Store) List(ctx context.Context, owner int64, f media.ListFilter) ([]media.Media, error) {
	s.mu.RLock()
	out := make([]media.Media, 0, len(s.items))
	for _, e := range s.items {
		if e.missing || e.binned() || e.m.OwnerID != owner || !matches(e.m, f) {
			continue
		}
		at, on := e.saved[f.List]
		if f.List != "" && !on {
			continue
		}
		m := clone(e.m)
		if f.Sort == media.SortSaved {
			m.SavedAt = at
		}
		out = append(out, m)
	}
	s.mu.RUnlock()

	order := func(a, b media.Media) int {
		return cmp.Or(cmp.Compare(a.SortTitle(), b.SortTitle()), cmp.Compare(a.ID, b.ID))
	}
	switch f.Sort {
	case media.SortRecent:
		order = func(a, b media.Media) int {
			return cmp.Or(b.AddedAt.Compare(a.AddedAt), cmp.Compare(b.ID, a.ID))
		}
	case media.SortDuration:
		order = func(a, b media.Media) int {
			return cmp.Or(cmp.Compare(lengthOf(b), lengthOf(a)), cmp.Compare(b.ID, a.ID))
		}
	case media.SortPlayed:
		for i := range out {
			if s.played == nil {
				break
			}
			if p, err := s.played.Get(ctx, owner, out[i].ID); err == nil {
				out[i].PlayedAt = p.UpdatedAt
			}
		}
		order = func(a, b media.Media) int {
			return cmp.Or(b.PlayedAt.Compare(a.PlayedAt), cmp.Compare(b.ID, a.ID))
		}
	}
	if f.Sort == media.SortSaved {
		order = func(a, b media.Media) int {
			return cmp.Or(b.SavedAt.Compare(a.SavedAt), cmp.Compare(b.ID, a.ID))
		}
	}
	if f.Reverse && f.Sort != media.SortRandom {
		forward := order
		order = func(a, b media.Media) int { return forward(b, a) }
	}
	slices.SortFunc(out, order)
	if f.Sort == media.SortRandom {
		if f.After != nil {
			return nil, errors.New("a random list has no next page")
		}
		rand.Shuffle(len(out), func(i, j int) { out[i], out[j] = out[j], out[i] })
	}
	if f.After != nil {
		pivot := media.Media{Title: f.After.Title, AddedAt: f.After.AddedAt, PlayedAt: f.After.PlayedAt,
			SavedAt: f.After.SavedAt, ID: f.After.ID,
			Video: &media.VideoMeta{DurationMs: f.After.DurationMs}}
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

// find returns an item in or out of the bin.
func (s *Store) find(owner int64, id string) (*entry, error) {
	e, ok := s.items[id]
	if !ok || e.missing || e.m.OwnerID != owner {
		return nil, fmt.Errorf("memstore: get %q: %w", id, media.ErrNotFound)
	}
	return e, nil
}

func (s *Store) get(owner int64, id string) (*entry, error) {
	e, err := s.find(owner, id)
	if err == nil && e.binned() {
		return nil, fmt.Errorf("memstore: %q is in the bin: %w", id, media.ErrNotFound)
	}
	return e, err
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
		var saved map[media.SavedList]time.Time
		if old, ok := s.items[m.ID]; ok {
			saved, m.Tags, m.Favorite, m.WatchLater = old.saved, old.m.Tags, old.m.Favorite, old.m.WatchLater
			m.AddedAt, m.BinnedAt = old.m.AddedAt, old.m.BinnedAt
			for _, a := range old.m.Actors {
				if a.Source == media.ActorManual && !m.HasActor(a.Name) {
					m.Actors = append(m.Actors, a)
				}
			}
		} else if m.AddedAt.IsZero() {
			m.AddedAt = seenAt.UTC()
		}
		s.items[m.ID] = &entry{m: m, lastSeen: seenAt, saved: saved}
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

// ListActors sums up visible videos per actor, by name.
func (s *Store) ListActors(ctx context.Context, owner int64, anime bool) ([]media.ActorCount, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.listActors(owner, anime), nil
}

func (s *Store) listActors(owner int64, anime bool) []media.ActorCount {
	counts := map[string]*media.ActorCount{}
	kept := map[string]*media.Portrait{}
	faces := map[string]media.Media{}
	for _, e := range s.items {
		if e.missing || e.binned() || e.m.OwnerID != owner {
			continue
		}
		if e.m.Anime != anime {
			continue
		}
		for _, a := range e.m.Actors {
			c := counts[a.Name]
			if c == nil {
				c = &media.ActorCount{Name: a.Name, AddedAt: e.m.AddedAt}
				counts[a.Name] = c
			}
			c.VideoCount++
			if e.m.AddedAt.Before(c.AddedAt) {
				c.AddedAt = e.m.AddedAt
			}
			c.DurationMs += lengthOf(e.m)
			if f, ok := s.faces[portraitKey{owner, a.Name}]; ok && f.MediaID == e.m.ID {
				c.FaceVersion = f.Version()
			}
			if e.m.Video == nil || !e.m.Video.HasThumbnail {
				continue
			}
			if s.pictures[portraitKey{owner, a.Name}] == e.m.ID {
				kept[a.Name] = &media.Portrait{MediaID: e.m.ID, Version: e.m.Version()}
			}
			if c.PortraitChosen {
				continue
			}
			if s.portraits[portraitKey{owner, a.Name}] == e.m.ID {
				c.PortraitChosen = true
				c.Portrait = &media.Portrait{MediaID: e.m.ID, Version: e.m.Version()}
				continue
			}
			if best, ok := faces[a.Name]; !ok || cmp.Or(cmp.Compare(len(e.m.Actors), len(best.Actors)),
				e.m.AddedAt.Compare(best.AddedAt), cmp.Compare(e.m.ID, best.ID)) < 0 {
				faces[a.Name] = e.m
				c.Portrait = &media.Portrait{MediaID: e.m.ID, Version: e.m.Version()}
			}
		}
	}
	out := make([]media.ActorCount, 0, len(counts))
	for _, c := range counts {
		if k := kept[c.Name]; k != nil && c.PortraitChosen && k.MediaID != c.Portrait.MediaID {
			c.Picture = k
		}
		out = append(out, *c)
	}
	slices.SortFunc(out, func(a, b media.ActorCount) int { return cmp.Compare(a.Name, b.Name) })
	return out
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
