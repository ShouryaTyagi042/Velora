// Package media holds Velora's domain types. It knows nothing about HTTP or storage.
package media

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"time"
)

// Kind discriminates what a Media item is and how it is consumed.
type Kind string

const (
	KindVideo Kind = "video" // one file, streamed by byte ranges
	KindComic Kind = "comic" // a folder of page images
)

// Valid reports whether k is a known kind.
func (k Kind) Valid() bool {
	return k == KindVideo || k == KindComic
}

// ActorSource says who owns an actor link (ADR 013).
type ActorSource string

const (
	ActorFromFolder ActorSource = "folder" // from movies/<actor>/; owned by the scanner
	ActorManual     ActorSource = "manual" // added in the app; owned by the user
)

// ActorTag is one actor on a video. An object, not a string, so the client can tell
// a removable (manual) tag from a folder one.
type ActorTag struct {
	Name   string      `json:"name"`
	Source ActorSource `json:"source"`
}

// ComicMeta is set by the scanner for comics.
type ComicMeta struct {
	PageCount int      `json:"pageCount"`
	Pages     []string `json:"-"` // natural-sorted page filenames; clients address pages by number
}

// Media is one item in the library. It is flat on purpose (ADR 002): kind-specific
// metadata hangs off it as optional pointers, nil for the other kind.
type Media struct {
	ID        string     `json:"id"`
	Title     string     `json:"title"`
	Kind      Kind       `json:"kind"`
	RelPath   string     `json:"-"` // slash-separated, relative to the library root; never sent
	MimeType  string     `json:"mimeType,omitempty"`
	SizeBytes int64      `json:"sizeBytes"`
	ModTime   time.Time  `json:"modTime"`
	AddedAt   time.Time  `json:"addedAt"`
	Actors    []ActorTag `json:"actors,omitempty"`
	Comic     *ComicMeta `json:"comic,omitempty"`
}

// IDFor returns the stable id for a library-relative path (ADR 004): the same path always
// gives the same id, across scans and restarts.
func IDFor(relPath string) string {
	sum := sha256.Sum256([]byte(relPath))
	return hex.EncodeToString(sum[:8])
}

// HasActor reports whether m carries an actor with exactly this name, whatever its source.
func (m Media) HasActor(name string) bool {
	for _, a := range m.Actors {
		if a.Name == name {
			return true
		}
	}
	return false
}

// ErrNotFound is returned by a Repository when no item has the requested id.
var ErrNotFound = errors.New("media: not found")
