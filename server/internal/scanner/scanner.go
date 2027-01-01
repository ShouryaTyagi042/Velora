// Package scanner turns a library directory into media records. It reads an fs.FS, so tests
// use fstest.MapFS and production uses os.DirFS — and it cannot escape the root it is given.
package scanner

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"strings"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/comics"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Result is what one scan found. Warnings are problems with individual entries; they never
// fail the scan, because one bad file mustn't hide the other 400.
type Result struct {
	Media    []media.Media
	Warnings []string
	// HasLibrary: at least one of the top-level folders exists. None means the library root looks
	// unmounted (an empty mount point), which the caller must not mistake for "everything deleted".
	HasLibrary bool
}

const ctxCheckEvery = 64

// Scan walks fsys from its root. It stops early only if ctx is cancelled.
func Scan(ctx context.Context, fsys fs.FS) (Result, error) {
	var res Result
	warn := func(format string, args ...any) { res.Warnings = append(res.Warnings, fmt.Sprintf(format, args...)) }
	n := 0

	err := fs.WalkDir(fsys, ".", func(p string, d fs.DirEntry, err error) error {
		n++
		if n%ctxCheckEvery == 0 {
			if err := ctx.Err(); err != nil {
				return err
			}
		}
		if p == "." {
			if err != nil {
				return err // the root itself is unreadable: that is a failed scan
			}
			return nil
		}
		if hidden(d.Name()) {
			if d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if err != nil {
			warn("%s: %v, skipped", p, err)
			if d != nil && d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}

		top, nested := cut(p)
		switch {
		case !nested: // a root entry
			if d.IsDir() && (top == moviesDir || top == animeDir || top == comicsDir) {
				res.HasLibrary = true
				return nil
			}
			warn("%s: not under movies/, anime/ or comics/, ignored", p)
			if d.IsDir() {
				return fs.SkipDir
			}
			return nil

		case top == moviesDir || top == animeDir:
			if d.IsDir() || !d.Type().IsRegular() {
				return nil // folders are walked; symlinks and devices are not followed (ADR 004)
			}
			mime := videoMimeType(d.Name())
			if mime == "" {
				return nil // posters, subtitles, nfo files: not ours
			}
			info, err := d.Info()
			if err != nil {
				warn("%s: %v, skipped", p, err)
				return nil
			}
			m := media.Media{
				ID:          media.IDFor(p),
				Fingerprint: media.IDFor(p),
				Title:       titleFor(d.Name()),
				Kind:        media.KindVideo,
				RelPath:     p,
				MimeType:    mime,
				SizeBytes:   info.Size(),
				ModTime:     info.ModTime().UTC(),
				Anime:       top == animeDir,
			}
			if actor := actorFor(p); actor != "" {
				m.Actors = []media.ActorTag{{Name: actor, Source: media.ActorFromFolder}}
			}
			res.Media = append(res.Media, m)
			return nil

		case top == comicsDir:
			if !d.IsDir() {
				return nil // loose files directly in comics/ are not comics
			}
			if m, ok := scanComic(fsys, p, d.Name(), warn); ok {
				res.Media = append(res.Media, m)
			}
			return fs.SkipDir // a comic's contents were read in one ReadDir
		}
		return nil
	})
	if err != nil && !errors.Is(err, fs.SkipDir) {
		return res, err
	}
	return res, nil
}

func scanComic(fsys fs.FS, dir, name string, warn func(string, ...any)) (media.Media, bool) {
	pages, subdirs, err := comics.ListPages(fsys, dir)
	if err != nil {
		warn("%s: %v, skipped", dir, err)
		return media.Media{}, false
	}
	for _, s := range subdirs {
		warn("%s/%s: folders inside a comic are ignored", dir, s)
	}
	if len(pages) == 0 {
		warn("%s: no images, skipped", dir)
		return media.Media{}, false
	}
	var size, newest int64
	names := make([]string, len(pages))
	for i, pg := range pages {
		names[i] = pg.Name
		size += pg.Size
		newest = max(newest, pg.ModTime)
	}
	return media.Media{
		ID:          media.IDFor(dir),
		Fingerprint: media.IDFor(dir),
		Title:       name,
		Kind:        media.KindComic,
		RelPath:     dir,
		SizeBytes:   size,
		ModTime:     time.Unix(0, newest).UTC(),
		Comic:       &media.ComicMeta{PageCount: len(pages), Pages: names},
	}, true
}

// cut returns the first path segment and whether p has more segments after it:
// "movies/a/b.mp4" → ("movies", true), "notes.txt" → ("notes.txt", false).
func cut(p string) (top string, nested bool) {
	top, _, nested = strings.Cut(p, "/")
	return top, nested
}
