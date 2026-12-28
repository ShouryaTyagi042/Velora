package shorts

import "testing"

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

func TestComicRun(t *testing.T) {
	for _, seed := range []string{"a", "b", "c", "d", "e"} {
		start, n := ComicRun(seed, "7", 40, 6)
		if n != 6 || start < 2 || start+n-1 > 40 {
			t.Errorf("seed %s: start %d len %d", seed, start, n)
		}
		if s2, _ := ComicRun(seed, "7", 40, 6); s2 != start {
			t.Error("not deterministic")
		}
	}
	if s, n := ComicRun("x", "1", 4, 6); s != 1 || n != 4 {
		t.Errorf("short comic: %d %d", s, n)
	}
	if s, n := ComicRun("x", "1", 7, 6); s != 2 || n != 6 {
		t.Errorf("7 pages: %d %d", s, n)
	}
	seen := map[int]bool{}
	for _, seed := range []string{"1", "2", "3", "4", "5", "6", "7", "8"} {
		s, _ := ComicRun(seed, "9", 100, 6)
		seen[s] = true
	}
	if len(seen) < 4 {
		t.Errorf("seeds barely change the run: %v", seen)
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
