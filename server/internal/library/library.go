// Package library runs scans: it reads the media directory and syncs the repository to it.
package library

import (
	"context"
	"io/fs"
	"log/slog"
	"sync"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/scanner"
)

// Store is what a scan writes to. memstore and postgres both satisfy it.
type Store interface {
	Sync(ctx context.Context, found []media.Media) error
}

// Report is the outcome of one scan.
type Report struct {
	Found    int           `json:"found"`
	Warnings []string      `json:"warnings"`
	Duration time.Duration `json:"-"`
	Millis   int64         `json:"durationMs"`
}

// Library owns the media directory.
type Library struct {
	FS    fs.FS
	Store Store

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
	if err := l.Store.Sync(ctx, res.Media); err != nil {
		return Report{}, err
	}
	d := time.Since(start)
	rep := Report{Found: len(res.Media), Warnings: res.Warnings, Duration: d, Millis: d.Milliseconds()}
	if rep.Warnings == nil {
		rep.Warnings = []string{}
	}
	slog.Info("scan done", "found", rep.Found, "warnings", len(rep.Warnings), "duration_ms", rep.Millis)
	for _, w := range rep.Warnings {
		slog.Warn("scan", "warning", w)
	}
	return rep, nil
}
