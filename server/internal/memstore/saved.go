package memstore

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

func (s *Store) SetSaved(ctx context.Context, owner int64, id string, list media.SavedList, on bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.get(owner, id)
	if err != nil {
		return err
	}
	if !on {
		delete(e.saved, list)
	} else if _, already := e.saved[list]; !already {
		if e.saved == nil {
			e.saved = map[media.SavedList]time.Time{}
		}
		e.saved[list] = time.Now().UTC()
	}
	_, e.m.Favorite = e.saved[media.Favorites]
	_, e.m.WatchLater = e.saved[media.WatchLater]
	return nil
}

func byName(a, b string) int { return cmp.Compare(strings.ToLower(a), strings.ToLower(b)) }

func (s *Store) ListTags(ctx context.Context, owner int64) ([]media.TagCount, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	counts := map[string]*media.TagCount{}
	covers := map[string]media.Media{}
	for _, e := range s.items {
		if e.missing || e.binned() || e.m.OwnerID != owner {
			continue
		}
		for _, t := range e.m.Tags {
			if counts[t] == nil {
				counts[t] = &media.TagCount{Name: t}
			}
			counts[t].Count++
			if e.m.Kind == media.KindVideo && (e.m.Video == nil || !e.m.Video.HasThumbnail) {
				continue
			}
			if s.tagCovers[portraitKey{owner, strings.ToLower(t)}] == e.m.ID {
				counts[t].Cover, counts[t].CoverChosen = &media.Portrait{MediaID: e.m.ID, Version: e.m.Version()}, true
			}
			if counts[t].CoverChosen {
				continue
			}
			if best, ok := covers[t]; !ok || cmp.Or(best.AddedAt.Compare(e.m.AddedAt), cmp.Compare(best.ID, e.m.ID)) < 0 {
				covers[t] = e.m
				counts[t].Cover = &media.Portrait{MediaID: e.m.ID, Version: e.m.Version()}
			}
		}
	}
	out := make([]media.TagCount, 0, len(counts))
	for _, c := range counts {
		out = append(out, *c)
	}
	slices.SortFunc(out, func(a, b media.TagCount) int { return byName(a.Name, b.Name) })
	return out, nil
}

func (s *Store) AddTag(ctx context.Context, owner int64, id, name string) (media.Media, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.get(owner, id)
	if err != nil {
		return media.Media{}, err
	}
	for _, o := range s.items { // spelled as it was first
		if o.m.OwnerID != owner {
			continue
		}
		if i := slices.IndexFunc(o.m.Tags, func(t string) bool { return strings.EqualFold(t, name) }); i >= 0 {
			name = o.m.Tags[i]
			break
		}
	}
	if !e.m.HasTag(name) {
		e.m.Tags = append(slices.Clone(e.m.Tags), name)
		slices.SortFunc(e.m.Tags, byName)
	}
	return clone(e.m), nil
}

func (s *Store) RemoveTag(ctx context.Context, owner int64, id, name string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.get(owner, id)
	if err != nil {
		return err
	}
	if !e.m.HasTag(name) {
		return fmt.Errorf("memstore: %q isn't tagged %q: %w", id, name, media.ErrNotFound)
	}
	e.m.Tags = slices.DeleteFunc(slices.Clone(e.m.Tags), func(t string) bool { return strings.EqualFold(t, name) })
	if len(e.m.Tags) == 0 {
		e.m.Tags = nil
	}
	return nil
}

func (s *Store) SetTagCover(ctx context.Context, owner int64, tag, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := portraitKey{owner, strings.ToLower(tag)}
	if id == "" {
		for _, e := range s.items {
			if e.m.OwnerID == owner && e.m.HasTag(tag) {
				delete(s.tagCovers, key)
				return nil
			}
		}
		return fmt.Errorf("memstore: tag %q: %w", tag, media.ErrNotFound)
	}
	e, err := s.get(owner, id)
	switch {
	case err != nil:
		return err
	case e.m.Kind != media.KindVideo:
		return media.ErrNotVideo
	case !e.m.HasTag(tag):
		return fmt.Errorf("memstore: %q isn't tagged %q: %w", id, tag, media.ErrNotFound)
	case e.m.Video == nil || !e.m.Video.HasThumbnail:
		return media.ErrNoPicture
	}
	s.tagCovers[key] = id
	return nil
}

func (s *Store) SetPortrait(ctx context.Context, owner int64, actor, id string, keepPicture bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := portraitKey{owner, actor}
	if id == "" {
		if err := s.known(owner, actor); err != nil {
			return err
		}
		delete(s.portraits, key)
		delete(s.pictures, key)
		return nil
	}
	e, err := s.get(owner, id)
	switch {
	case err != nil:
		return err
	case e.m.Kind != media.KindVideo:
		return media.ErrNotVideo
	case !e.m.HasActor(actor):
		return fmt.Errorf("memstore: %q has no actor %q: %w", id, actor, media.ErrNotFound)
	case e.m.Video == nil || !e.m.Video.HasThumbnail:
		return media.ErrNoPicture
	}
	kept := ""
	if keepPicture {
		for _, c := range s.listActors(owner, e.m.Anime) {
			if c.Name != actor || c.Portrait == nil {
				continue
			}
			kept = c.Portrait.MediaID
			if c.Picture != nil {
				kept = c.Picture.MediaID
			}
		}
	}
	s.pictures[key] = kept
	s.portraits[key] = id
	return nil
}

// known: the actor is in one of the owner's visible videos.
func (s *Store) known(owner int64, actor string) error {
	for _, e := range s.items {
		if e.m.OwnerID == owner && !e.missing && !e.binned() && e.m.HasActor(actor) {
			return nil
		}
	}
	return fmt.Errorf("memstore: actor %q: %w", actor, media.ErrNotFound)
}

func (s *Store) SetFace(ctx context.Context, owner int64, actor string, f media.Face) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	e, err := s.get(owner, f.MediaID)
	switch {
	case err != nil:
		return err
	case e.m.Kind != media.KindVideo:
		return media.ErrNotVideo
	case !e.m.HasActor(actor):
		return fmt.Errorf("memstore: %q has no actor %q: %w", f.MediaID, actor, media.ErrNotFound)
	}
	s.faces[portraitKey{owner, actor}] = f
	return nil
}

func (s *Store) ClearFace(ctx context.Context, owner int64, actor string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.known(owner, actor); err != nil {
		return err
	}
	delete(s.faces, portraitKey{owner, actor})
	return nil
}

func (s *Store) Face(ctx context.Context, owner int64, actor string) (media.Face, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	f, ok := s.faces[portraitKey{owner, actor}]
	if ok {
		if e, err := s.get(owner, f.MediaID); err == nil && e.m.HasActor(actor) {
			return f, nil
		}
	}
	return media.Face{}, fmt.Errorf("memstore: actor %q has no chosen frame: %w", actor, media.ErrNotFound)
}
