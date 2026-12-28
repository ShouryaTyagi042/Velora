package scanner

import (
	"path"
	"strings"
)

// Video containers Velora serves as-is (ADR 005: no transcoding). The MIME type is what
// the player sees in Content-Type, so it is explicit rather than sniffed.
var videoTypes = map[string]string{
	".mp4":  "video/mp4",
	".m4v":  "video/x-m4v",
	".mov":  "video/quicktime",
	".mkv":  "video/x-matroska",
	".webm": "video/webm",
}

func videoMimeType(name string) string {
	return videoTypes[strings.ToLower(path.Ext(name))]
}
