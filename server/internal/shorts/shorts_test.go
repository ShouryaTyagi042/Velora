package shorts

import (
	"fmt"
	"testing"
)

func TestClipStarts(t *testing.T) {
	min := int64(60_000)
	clips := ClipStarts(100*min, 3, 30_000)
	if len(clips) != 3 || clips[0].StartMs != 10*min || clips[2].StartMs != 85*min {
		t.Fatalf("100 min film: %+v", clips)
	}
	for _, c := range clips {
		if c.StartMs+c.DurationMs > 100*min {
			t.Errorf("clip past the end: %+v", c)
		}
	}
	if c := ClipStarts(90_000, 3, 30_000); len(c) != 3 || c[2].StartMs+c[2].DurationMs > 90_000 {
		t.Errorf("90 s: %+v", c) // 85% would end past the file; clamped
	}
	if c := ClipStarts(45_000, 3, 30_000); len(c) != 1 || c[0].StartMs != 0 || c[0].DurationMs != 45_000 {
		t.Errorf("45 s clip = whole file: %+v", c)
	}
	if c := ClipStarts(0, 3, 30_000); c != nil {
		t.Errorf("zero duration: %+v", c)
	}
	a, b := ClipStarts(7_777_777, 3, 30_000), ClipStarts(7_777_777, 3, 30_000)
	for i := range a {
		if a[i] != b[i] {
			t.Fatal("not deterministic")
		}
	}
}

func TestComicPages(t *testing.T) {
	for _, seed := range []string{"a", "b", "c", "d", "e"} {
		p := ComicPages(seed, "7", 100, 15)
		if len(p) != 15 || p[0] != 2 || p[14] != 90 {
			t.Errorf("seed %s: %v", seed, p)
		}
		for i := 1; i < len(p); i++ {
			if p[i] <= p[i-1] {
				t.Errorf("seed %s: not in order: %v", seed, p)
			}
		}
		// Start run 2-4, middle run of 9 around 40-60%, end run 88-90.
		if p[3] < 40-5 || p[11] > 60+5 || p[12] != 88 {
			t.Errorf("seed %s: runs misplaced: %v", seed, p)
		}
		if q := ComicPages(seed, "7", 100, 15); fmt.Sprint(q) != fmt.Sprint(p) {
			t.Error("not deterministic")
		}
	}
	if p := ComicPages("x", "1", 4, 15); fmt.Sprint(p) != "[1 2 3 4]" {
		t.Errorf("short comic: %v", p)
	}
	if p := ComicPages("x", "1", 16, 15); fmt.Sprint(p) != "[2 3 4 5 6 7 8 9 10 11 12 13 14 15 16]" {
		t.Errorf("16 pages: %v", p)
	}
	for pc := 16; pc < 60; pc++ {
		p := ComicPages("s", "1", pc, 15)
		if len(p) != 15 || p[0] < 2 || p[14] > pc {
			t.Fatalf("%d pages: %v", pc, p)
		}
		for i := 1; i < len(p); i++ {
			if p[i] <= p[i-1] {
				t.Fatalf("%d pages: overlap %v", pc, p)
			}
		}
	}
	seen := map[int]bool{}
	for _, seed := range []string{"1", "2", "3", "4", "5", "6", "7", "8"} {
		seen[ComicPages(seed, "9", 200, 15)[3]] = true
	}
	if len(seen) < 4 {
		t.Errorf("seeds barely move the middle: %v", seen)
	}
}

func TestPickClip(t *testing.T) {
	if PickClip("s", "1", 1) != 0 {
		t.Fatal()
	}
	seen := map[int]bool{}
	for _, id := range []string{"1", "2", "3", "4", "5", "6", "7", "8", "9"} {
		seen[PickClip("seed", id, 3)] = true
	}
	if len(seen) != 3 {
		t.Errorf("clips used: %v", seen)
	}
}
