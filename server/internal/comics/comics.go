// Package comics knows what a comic page is and how pages are ordered.
package comics

import (
	"io/fs"
	"path"
	"slices"
	"strings"
)

var pageTypes = map[string]string{
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
	".gif":  "image/gif",
}

// PageMimeType returns the MIME type for a page filename, or "" if it isn't a page.
func PageMimeType(name string) string {
	return pageTypes[strings.ToLower(path.Ext(name))]
}

// IsPage reports whether name is a visible image file we serve as a page.
func IsPage(name string) bool {
	return !strings.HasPrefix(name, ".") && PageMimeType(name) != ""
}

// NaturalCompare orders strings so that digit runs compare by value: "page-2" < "page-10".
// Ties on value (e.g. "01" vs "1") fall back to plain comparison so the order is total.
func NaturalCompare(a, b string) int {
	la, lb := strings.ToLower(a), strings.ToLower(b)
	i, j := 0, 0
	for i < len(la) && j < len(lb) {
		ca, cb := la[i], lb[j]
		if isDigit(ca) && isDigit(cb) {
			si := i
			for i < len(la) && isDigit(la[i]) {
				i++
			}
			sj := j
			for j < len(lb) && isDigit(lb[j]) {
				j++
			}
			na := strings.TrimLeft(la[si:i], "0")
			nb := strings.TrimLeft(lb[sj:j], "0")
			if len(na) != len(nb) {
				return cmpInt(len(na), len(nb))
			}
			if c := strings.Compare(na, nb); c != 0 {
				return c
			}
			continue
		}
		if ca != cb {
			return cmpInt(int(ca), int(cb))
		}
		i++
		j++
	}
	if c := cmpInt(len(la)-i, len(lb)-j); c != 0 {
		return c
	}
	return strings.Compare(a, b)
}

func isDigit(c byte) bool { return c >= '0' && c <= '9' }

func cmpInt(a, b int) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}

// Page is one page file found in a comic folder.
type Page struct {
	Name    string
	Size    int64
	ModTime int64 // unix nanoseconds
}

// ListPages reads one comic folder and returns its page files in natural order, plus the
// names of any subdirectories (which are not part of the comic).
func ListPages(fsys fs.FS, dir string) (pages []Page, subdirs []string, err error) {
	entries, err := fs.ReadDir(fsys, dir)
	if err != nil {
		return nil, nil, err
	}
	for _, e := range entries {
		name := e.Name()
		if strings.HasPrefix(name, ".") {
			continue
		}
		if e.IsDir() {
			subdirs = append(subdirs, name)
			continue
		}
		if !IsPage(name) || !e.Type().IsRegular() {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue // vanished between ReadDir and Info; the next scan sees the truth
		}
		pages = append(pages, Page{Name: name, Size: info.Size(), ModTime: info.ModTime().UnixNano()})
	}
	slices.SortFunc(pages, func(a, b Page) int { return NaturalCompare(a.Name, b.Name) })
	return pages, subdirs, nil
}
