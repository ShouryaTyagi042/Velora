package memstore

import (
	"cmp"
	"context"
	"slices"
	"sync"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/progress"
)

type progressKey struct {
	user  int64
	media string
}

// Progress is an in-memory progress.Store for tests. It applies the same timestamp guard.
type Progress struct {
	mu   sync.Mutex
	rows map[progressKey]progress.Progress
	// Media, if set, is consulted so unknown ids are ErrNotFound like the FK in Postgres.
	Media media.Repository
}

func NewProgress(repo media.Repository) *Progress {
	p := &Progress{rows: map[progressKey]progress.Progress{}, Media: repo}
	if s, ok := repo.(*Store); ok {
		s.played = p
	}
	return p
}

func (s *Progress) put(ctx context.Context, user int64, p progress.Progress) (progress.Progress, error) {
	if s.Media != nil {
		if _, err := s.Media.Get(ctx, user, p.MediaID); err != nil {
			return progress.Progress{}, err
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	k := progressKey{user, p.MediaID}
	if old, ok := s.rows[k]; ok && !old.UpdatedAt.Before(p.UpdatedAt) {
		return old, nil // stale or replayed: keep what we have
	}
	s.rows[k] = p
	return p, nil
}

func (s *Progress) PutVideo(ctx context.Context, user int64, id string, pos, dur int64, at time.Time) (progress.Progress, error) {
	return s.put(ctx, user, progress.Progress{MediaID: id, Kind: media.KindVideo, PositionMs: pos, DurationMs: dur,
		Completed: progress.VideoCompleted(pos, dur), UpdatedAt: at.UTC()})
}

func (s *Progress) PutComic(ctx context.Context, user int64, id string, page, count int, at time.Time) (progress.Progress, error) {
	return s.put(ctx, user, progress.Progress{MediaID: id, Kind: media.KindComic, Page: page, PageCount: count,
		Completed: progress.ComicCompleted(page, count), UpdatedAt: at.UTC()})
}

func (s *Progress) Get(ctx context.Context, user int64, id string) (progress.Progress, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p, ok := s.rows[progressKey{user, id}]
	if !ok {
		return p, progress.ErrNotFound
	}
	return p, nil
}

func (s *Progress) ForMedia(ctx context.Context, user int64, ids []string) (map[string]progress.Progress, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := map[string]progress.Progress{}
	for _, id := range ids {
		if p, ok := s.rows[progressKey{user, id}]; ok {
			out[id] = p
		}
	}
	return out, nil
}

func (s *Progress) Continue(ctx context.Context, user int64, kind media.Kind, limit int) ([]progress.Progress, error) {
	s.mu.Lock()
	var out []progress.Progress
	for k, p := range s.rows {
		if k.user == user && p.Kind == kind && !p.Completed {
			out = append(out, p)
		}
	}
	s.mu.Unlock()
	slices.SortFunc(out, func(a, b progress.Progress) int { return cmp.Compare(b.UpdatedAt.UnixNano(), a.UpdatedAt.UnixNano()) })
	if len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}
