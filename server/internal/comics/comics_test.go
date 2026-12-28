package comics

import (
	"slices"
	"testing"
)

func TestNaturalCompare(t *testing.T) {
	got := []string{"page-10.png", "page-2.png", "page-1.png", "Page-3.png", "001.jpg", "1.jpg", "cover.jpg"}
	slices.SortFunc(got, NaturalCompare)
	want := []string{"001.jpg", "1.jpg", "cover.jpg", "page-1.png", "page-2.png", "Page-3.png", "page-10.png"}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v\nwant %v", got, want)
	}
}

func TestIsPage(t *testing.T) {
	for name, want := range map[string]bool{"a.JPG": true, "a.png": true, "._a.png": false, "notes.txt": false, ".DS_Store": false} {
		if IsPage(name) != want {
			t.Errorf("IsPage(%q) = %v", name, !want)
		}
	}
}
