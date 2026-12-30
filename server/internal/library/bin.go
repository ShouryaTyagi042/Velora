package library

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"strings"
	"syscall"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Files deletes from a directory tree. *os.Root satisfies it, so a path can't leave the tree.
type Files interface {
	Remove(name string) error
	Stat(name string) (fs.FileInfo, error)
}

var (
	// ErrReadOnly: the server may not delete from the media directory.
	ErrReadOnly = errors.New("the media directory is read-only for the server")
	// ErrOffline: the file isn't there, but neither is the folder it lived in.
	ErrOffline = errors.New("the account's media folder isn't there: is the drive mounted?")
)

// Bin deletes binned videos for good: the file, its row, and everything generated from it.
type Bin struct {
	Library *Library
	Store   media.Purger
	Media   Files
	Cache   Files // may be nil
}

// Delete deletes one binned item. This is the only code in Velora that removes a media file.
//
// It takes the scan lock: a scan that had already listed the file would otherwise write it
// back as a new, visible item after it was gone.
func (b *Bin) Delete(ctx context.Context, owner int64, id string) error {
	b.Library.mu.Lock()
	defer b.Library.mu.Unlock()
	cached, err := b.Store.Purge(ctx, owner, id, b.remove)
	if err != nil {
		return err
	}
	slog.Info("deleted from bin", "id", id, "owner", owner)
	if b.Cache != nil {
		for _, p := range cached {
			if err := b.Cache.Remove(p); err != nil && !errors.Is(err, fs.ErrNotExist) {
				slog.Warn("delete generated file; cleanup will retry", "path", p, "err", err)
			}
		}
	}
	return nil
}

func (b *Bin) remove(relPath string) error {
	err := b.Media.Remove(relPath)
	switch {
	case err == nil:
		return nil
	case errors.Is(err, fs.ErrPermission), errors.Is(err, syscall.EROFS):
		return fmt.Errorf("%w: %w", ErrReadOnly, err)
	case errors.Is(err, fs.ErrNotExist):
		// Already gone is as good as deleted, unless the whole drive is: then the file would be
		// back at the next mount.
		parts := strings.SplitN(relPath, "/", 3) // <username>/movies/…
		if len(parts) == 3 {
			if _, serr := b.Media.Stat(parts[0] + "/" + parts[1]); serr != nil {
				return ErrOffline
			}
		}
		return nil
	default:
		return err
	}
}
