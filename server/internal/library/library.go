// Package library runs scans: it reads the media directory and syncs the repository to it.
//
// The root holds one folder per account (ADR 016), and each folder is a library in the ADR 013
// layout:
//
//	<root>/<username>/movies/<actor>/…/<title>.<ext>
//	<root>/<username>/anime/<series>/…/<title>.<ext>
//	<root>/<username>/comics/<title>/<pages>
//
// A folder matches the account whose username equals its name, ignoring case ("Shourya/" is
// the account "shourya"). Each account's items are synced on their own, so one user's
// unplugged or emptied folder never touches another user's library.
package library

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
	"github.com/ShouryaTyagi042/Velora/server/internal/scanner"
)

// Report is the outcome of one scan.
type Report struct {
	Found    int           `json:"found"`
	Videos   int           `json:"videos"`
	Comics   int           `json:"comics"`
	Missing  int           `json:"missing"`  // newly marked missing by this scan
	Accounts int           `json:"accounts"` // account folders synced
	Warnings []string      `json:"warnings"`
	Duration time.Duration `json:"-"`
	Millis   int64         `json:"durationMs"`
}

// Summary is the report without its warnings, for a whole-library scan anyone can see: the
// warnings name other users' files. They are in the server log.
func (r Report) Summary() Report {
	r.Warnings = []string{}
	return r
}

// ErrNotMounted: no account folder under the root has a movies/, anime/ or comics/ folder.
var ErrNotMounted = errors.New("no account folder under the library root has a movies/, anime/ or comics/ folder " +
	"(expected <root>/<username>/movies, …/anime or …/comics): is the drive mounted? nothing was changed")

// ErrNoFolder: the account has no folder under the root, or it holds none of movies/, anime/ and comics/.
var ErrNoFolder = errors.New("no media folder for this account: expected <root>/<username>/movies, …/anime or …/comics")

// Users lists the accounts a folder can belong to.
type Users interface {
	ListUsers(ctx context.Context) ([]auth.User, error)
}

// Library owns the media directory.
type Library struct {
	FS    fs.FS
	Store media.Syncer
	Users Users
	// OnScanned runs after every successful scan (main wakes the extractor here).
	OnScanned func()

	mu sync.Mutex // one scan at a time; a second caller waits rather than racing the first
}

// folder is one account folder found under the root.
type folder struct {
	dir  string
	user auth.User
}

// Scan walks every account folder and syncs each account to what it found.
func (l *Library) Scan(ctx context.Context) (Report, error) {
	return l.scan(ctx, 0)
}

// ScanUser walks one account's folder only: what a user's "rescan" does. Its report names
// only that user's files.
func (l *Library) ScanUser(ctx context.Context, userID int64) (Report, error) {
	if userID <= 0 {
		return Report{}, fmt.Errorf("scan user %d: %w", userID, ErrNoFolder)
	}
	return l.scan(ctx, userID)
}

// scan does the work; only > 0 limits it to that account.
func (l *Library) scan(ctx context.Context, only int64) (Report, error) {
	l.mu.Lock()
	defer l.mu.Unlock()

	start := time.Now()
	folders, rootWarnings, err := l.folders(ctx, only)
	if err != nil {
		return Report{}, err
	}
	rep := Report{Warnings: []string{}}
	if only == 0 {
		rep.Warnings = append(rep.Warnings, rootWarnings...)
	}
	for _, f := range folders {
		n, err := l.scanFolder(ctx, f, start, &rep)
		if err != nil {
			return Report{}, err
		}
		rep.Accounts += n
	}
	// A drive that isn't mounted looks like an empty directory. Syncing that would mark every
	// library missing; refuse instead and keep the last good state (drill 10).
	if rep.Accounts == 0 {
		if only != 0 {
			return Report{}, ErrNoFolder
		}
		for _, w := range rep.Warnings {
			slog.Warn("scan", "warning", w)
		}
		return Report{}, ErrNotMounted
	}
	rep.Duration = time.Since(start)
	rep.Millis = rep.Duration.Milliseconds()
	slog.Info("scan done", "accounts", rep.Accounts, "videos", rep.Videos, "comics", rep.Comics,
		"missing", rep.Missing, "warnings", len(rep.Warnings), "duration_ms", rep.Millis)
	for _, w := range rep.Warnings {
		slog.Warn("scan", "warning", w)
	}
	if l.OnScanned != nil {
		l.OnScanned()
	}
	return rep, nil
}

// folders matches the root's folders to accounts. The warnings are about the root itself
// (strays, unknown names), so they belong to no one user.
func (l *Library) folders(ctx context.Context, only int64) ([]folder, []string, error) {
	if l.Users == nil {
		return nil, nil, errors.New("library: no user list configured")
	}
	users, err := l.Users.ListUsers(ctx)
	if err != nil {
		return nil, nil, fmt.Errorf("list users: %w", err)
	}
	byName := make(map[string]auth.User, len(users))
	for _, u := range users {
		byName[strings.ToLower(u.Username)] = u
	}
	entries, err := fs.ReadDir(l.FS, ".") // sorted by name: the first of two case variants wins
	if err != nil {
		return nil, nil, err // the root itself is unreadable: a failed scan
	}
	var (
		out      []folder
		warnings []string
		claimed  = map[int64]string{}
	)
	warn := func(format string, args ...any) { warnings = append(warnings, fmt.Sprintf(format, args...)) }
	for _, e := range entries {
		name := e.Name()
		if strings.HasPrefix(name, ".") {
			continue
		}
		if !e.IsDir() {
			warn("%s: not inside an account folder, ignored", name)
			continue
		}
		u, ok := byName[strings.ToLower(name)]
		if !ok {
			if name == "movies" || name == "anime" || name == "comics" {
				warn("%s/: media now lives in <username>/%s/, one folder per account; not scanned", name, name)
			} else {
				warn("%s/: no account named %q, ignored (create it with velora-admin create-user)", name, name)
			}
			continue
		}
		if prev, dup := claimed[u.ID]; dup {
			warn("%s/: %s/ is already the folder of account %q, ignored", name, prev, u.Username)
			continue
		}
		claimed[u.ID] = name
		if only == 0 || u.ID == only {
			out = append(out, folder{dir: name, user: u})
		}
	}
	return out, warnings, nil
}

// scanFolder scans and syncs one account. It returns 1 if the account was synced, 0 if its
// folder looked unmounted or unreadable and was left as it was.
func (l *Library) scanFolder(ctx context.Context, f folder, seenAt time.Time, rep *Report) (int, error) {
	warn := func(format string, args ...any) { rep.Warnings = append(rep.Warnings, fmt.Sprintf(format, args...)) }
	sub, err := fs.Sub(l.FS, f.dir)
	if err != nil {
		return 0, err
	}
	res, err := scanner.Scan(ctx, sub)
	if err != nil {
		if ctx.Err() != nil {
			return 0, ctx.Err()
		}
		warn("%s/: %v, left as it was", f.dir, err)
		return 0, nil
	}
	for _, w := range res.Warnings {
		warn("%s/%s", f.dir, w)
	}
	// Same guard as the whole root, per account: an empty folder is not "everything deleted".
	if !res.HasLibrary {
		warn("%s/: no movies/, anime/ or comics/ folder, left as it was", f.dir)
		return 0, nil
	}
	// The scanner saw paths relative to the account folder; the store keys on paths relative
	// to the root, so two accounts' movies/a.mp4 are different items.
	for i := range res.Media {
		m := &res.Media[i]
		m.RelPath = f.dir + "/" + m.RelPath
		m.ID = media.IDFor(m.RelPath)
		m.Fingerprint = m.ID
		m.OwnerID = f.user.ID
	}
	st, err := l.Store.Sync(ctx, f.user.ID, res.Media, seenAt)
	if err != nil {
		return 0, fmt.Errorf("sync %s: %w", f.dir, err)
	}
	rep.Found += len(res.Media)
	rep.Videos += st.Videos
	rep.Comics += st.Comics
	rep.Missing += st.Missing
	slog.Info("scan account", "user", f.user.Username, "folder", f.dir, "videos", st.Videos,
		"comics", st.Comics, "missing", st.Missing)
	return 1, nil
}

// Mounted reports whether any folder under the root looks like an account library (has a
// movies/, anime/ or comics/ folder). The readiness check uses it; it doesn't consult accounts.
func Mounted(fsys fs.FS) bool {
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return false
	}
	for _, e := range entries {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		for _, sub := range []string{"movies", "anime", "comics"} {
			if fi, err := fs.Stat(fsys, e.Name()+"/"+sub); err == nil && fi.IsDir() {
				return true
			}
		}
	}
	return false
}
