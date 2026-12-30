// Package cleanup removes what the server generated and no longer needs: temp files left by a
// crash (kill -9 mid-ffmpeg), cache files no media references any more (shorts beyond a lowered
// K, artefacts of items missing for a month), and expired sessions.
package cleanup

import (
	"context"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Store says which cache files are still wanted and expires sessions.
type Store interface {
	// ReferencedCachePaths returns cache-relative paths still in use. Items missing since
	// before missingBefore no longer count: their files can go.
	ReferencedCachePaths(ctx context.Context, missingBefore time.Time) (map[string]bool, error)
	DeleteExpiredSessions(ctx context.Context, now time.Time) (int64, error)
}

type Report struct {
	TempsRemoved    int   `json:"tempsRemoved"`
	OrphansRemoved  int   `json:"orphansRemoved"`
	BytesFreed      int64 `json:"bytesFreed"`
	SessionsExpired int64 `json:"sessionsExpired"`
}

// Dirs are the cache subdirectories cleanup owns. Anything else in the cache dir is left alone.
var Dirs = []string{"thumbs", "previews", "storyboards", "shorts", "faces"}

// Run cleans cacheDir. Files younger than minAge are never touched, so a file renamed into
// place a moment before its database row is written isn't mistaken for an orphan. At startup
// (nothing generating yet) minAge can be 0 for temp files: pass tempMinAge separately.
func Run(ctx context.Context, cacheDir string, store Store, now time.Time, minAge, tempMinAge time.Duration, keepMissing time.Duration) (Report, error) {
	var rep Report
	refs, err := store.ReferencedCachePaths(ctx, now.Add(-keepMissing))
	if err != nil {
		return rep, err
	}
	for _, sub := range Dirs {
		root := filepath.Join(cacheDir, sub)
		err := filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
			if err != nil {
				if os.IsNotExist(err) {
					return fs.SkipDir
				}
				return nil
			}
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if d.IsDir() {
				return nil
			}
			info, err := d.Info()
			if err != nil {
				return nil
			}
			age := now.Sub(info.ModTime())
			rel, _ := filepath.Rel(cacheDir, p)
			rel = filepath.ToSlash(rel)
			switch {
			case strings.HasPrefix(d.Name(), ".tmp-"):
				if age >= tempMinAge && os.Remove(p) == nil {
					rep.TempsRemoved++
					rep.BytesFreed += info.Size()
				}
			case !refs[rel] && age >= minAge:
				if os.Remove(p) == nil {
					rep.OrphansRemoved++
					rep.BytesFreed += info.Size()
				}
			}
			return nil
		})
		if err != nil && ctx.Err() != nil {
			return rep, err
		}
		removeEmptyDirs(root)
	}
	n, err := store.DeleteExpiredSessions(ctx, now)
	rep.SessionsExpired = n
	if rep.TempsRemoved+rep.OrphansRemoved > 0 || n > 0 {
		slog.Info("cleanup", "temps", rep.TempsRemoved, "orphans", rep.OrphansRemoved, "bytes_freed", rep.BytesFreed, "sessions_expired", n)
	}
	return rep, err
}

// removeEmptyDirs deletes empty subdirectories (a video's shorts folder after its clips went).
func removeEmptyDirs(root string) {
	var dirs []string
	filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err == nil && d.IsDir() && p != root {
			dirs = append(dirs, p)
		}
		return nil
	})
	for i := len(dirs) - 1; i >= 0; i-- {
		os.Remove(dirs[i]) // fails, harmlessly, when not empty
	}
}
