// Package library runs scans: it reads the media directory and syncs the repository to it.
package library

import (
	"context"
	"errors"
	"io/fs"
	"log/slog"
	"sync"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/scanner"
)

// Report is the outcome of one scan.
type Report struct {
	Found    int           `json:"found"`
	Videos   int           `json:"videos"`
	Comics   int           `json:"comics"`
	Missing  int           `json:"missing"` // newly marked missing by this scan
	Warnings []string      `json:"warnings"`
	Duration time.Duration `json:"-"`
	Millis   int64         `json:"durationMs"`
}

// ErrNotMounted: the library root has neither movies/ nor comics/.
var ErrNotMounted = errors.New("library root has no movies/ or comics/ folder: is the drive mounted? nothing was changed")

// Library owns the media directory.
type Library struct {
	FS    fs.FS
	Store media.Syncer
	// OnScanned runs after every successful scan (main wakes the extractor here).
	OnScanned func()

	mu sync.Mutex // one scan at a time; a second caller waits rather than racing the first
}

// Scan walks the library and syncs the store to what it found.
func (l *Library) Scan(ctx context.Context) (Report, error) {
	l.mu.Lock()
	defer l.mu.Unlock()

	start := time.Now()
	res, err := scanner.Scan(ctx, l.FS)
	if err != nil {
		return Report{}, err
	}
	// A drive that isn't mounted looks like an empty directory. Syncing that would mark the
	// whole library missing; refuse instead and keep the last good state (drill 10).
	if !res.HasMovies && !res.HasComics {
		return Report{}, ErrNotMounted
	}
	st, err := l.Store.Sync(ctx, res.Media, start)
	if err != nil {
		return Report{}, err
	}
	d := time.Since(start)
	rep := Report{Found: len(res.Media), Videos: st.Videos, Comics: st.Comics, Missing: st.Missing,
		Warnings: res.Warnings, Duration: d, Millis: d.Milliseconds()}
	if rep.Warnings == nil {
		rep.Warnings = []string{}
	}
	slog.Info("scan done", "videos", rep.Videos, "comics", rep.Comics, "missing", rep.Missing,
		"warnings", len(rep.Warnings), "duration_ms", rep.Millis)
	for _, w := range rep.Warnings {
		slog.Warn("scan", "warning", w)
	}
	if l.OnScanned != nil {
		l.OnScanned()
	}
	return rep, nil
}
