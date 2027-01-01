package scanner

import (
	"path"
	"strings"
)

// The library contract (ADR 013):
//
//	movies/<actor>/…/<title>.<ext>   a video; the first folder under movies/ is its actor
//	movies/<title>.<ext>             a video with no actor
//	anime/<series>/…/<title>.<ext>   an episode; the first folder under anime/ is its series
//	anime/<title>.<ext>              anime with no series
//	comics/<title>/<page images>     a comic; one folder = one comic
//
// Anything else is ignored, with a warning where a human probably made a mistake.
const (
	moviesDir = "movies"
	animeDir  = "anime"
	comicsDir = "comics"
)

func hidden(name string) bool { return strings.HasPrefix(name, ".") }

// actorFor returns the folder actor of a video at relPath (under movies/), or the series of one under anime/, or "".
func actorFor(relPath string) string {
	parts := strings.Split(relPath, "/")
	if len(parts) < 3 { // movies/<file> or anime/<file>
		return ""
	}
	return parts[1]
}

func titleFor(name string) string {
	return strings.TrimSuffix(name, path.Ext(name))
}
