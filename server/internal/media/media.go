// Package media holds Velora's domain types. It knows nothing about HTTP or storage.
package media

import (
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

// Media is one item in the library. It is flat on purpose (ADR 002): kind-specific
// metadata hangs off it as optional fields added by later milestones.
type Media struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Kind      Kind      `json:"kind"`
	RelPath   string    `json:"-"` // relative to the library root; never sent to clients
	SizeBytes int64     `json:"sizeBytes"`
	AddedAt   time.Time `json:"addedAt"`
}

// ErrNotFound is returned by a Repository when no item has the requested id.
var ErrNotFound = errors.New("media: not found")
