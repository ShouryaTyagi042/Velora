package progress

import "testing"

func TestVideoCompleted(t *testing.T) {
	const min = 60_000
	cases := []struct {
		pos, dur int64
		want     bool
	}{
		{0, 90 * min, false},
		{80 * min, 90 * min, false},
		{86 * min, 90 * min, true}, // 5% of 90 min = 4.5 min tail
		{110 * min, 120 * min, false},
		{116 * min, 120 * min, true}, // tail capped at 5 min
		{170_000, 200_000, true},     // short clip: at least 30 s tail
		{160_000, 200_000, false},
		{5, 0, false},
	}
	for _, c := range cases {
		if got := VideoCompleted(c.pos, c.dur); got != c.want {
			t.Errorf("VideoCompleted(%d, %d) = %v", c.pos, c.dur, got)
		}
	}
}

func TestComicCompleted(t *testing.T) {
	if ComicCompleted(23, 24) || !ComicCompleted(24, 24) || ComicCompleted(1, 0) {
		t.Fatal("ComicCompleted")
	}
}
