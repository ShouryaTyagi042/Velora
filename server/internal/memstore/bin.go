package memstore

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

func (s *Store) setBinned(owner int64, id string, binned bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.find(owner, id)
	if err != nil {
		return err
	}
	if e.m.Kind != media.KindVideo {
		return media.ErrNotVideo
	}
	switch {
	case !binned:
		e.m.BinnedAt = nil
	case !e.binned():
		now := time.Now().UTC()
		e.m.BinnedAt = &now
	}
	return nil
}

func (s *Store) MoveToBin(ctx context.Context, owner int64, id string) error {
	return s.setBinned(owner, id, true)
}

func (s *Store) Restore(ctx context.Context, owner int64, id string) error {
	return s.setBinned(owner, id, false)
}

func (s *Store) ListBin(ctx context.Context, owner int64) ([]media.Media, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := []media.Media{}
	for _, e := range s.items {
		if e.binned() && !e.missing && e.m.OwnerID == owner {
			out = append(out, clone(e.m))
		}
	}
	slices.SortFunc(out, func(a, b media.Media) int {
		return cmp.Or(b.BinnedAt.Compare(*a.BinnedAt), cmp.Compare(b.ID, a.ID))
	})
	return out, nil
}

func (s *Store) getBinned(owner int64, id string) (*entry, error) {
	e, err := s.find(owner, id)
	if err == nil && !e.binned() {
		return nil, fmt.Errorf("memstore: %q is not in the bin: %w", id, media.ErrNotFound)
	}
	return e, err
}

func (s *Store) GetBinned(ctx context.Context, owner int64, id string) (media.Media, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	e, err := s.getBinned(owner, id)
	if err != nil {
		return media.Media{}, err
	}
	return clone(e.m), nil
}

func (s *Store) Purge(ctx context.Context, owner int64, id string, remove func(relPath string) error) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.getBinned(owner, id)
	if err != nil {
		return nil, err
	}
	if err := remove(e.m.RelPath); err != nil {
		return nil, err
	}
	delete(s.items, id)
	var cached []string
	if v := e.m.Video; v != nil {
		for _, p := range []string{v.ThumbPath, v.PreviewPath, v.StoryboardPath} {
			if p != "" {
				cached = append(cached, p)
			}
		}
	}
	return cached, nil
}
