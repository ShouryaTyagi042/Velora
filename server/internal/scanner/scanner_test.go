package scanner

import (
	"context"
	"io/fs"
	"slices"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

func library() fstest.MapFS {
	f := func() *fstest.MapFile { return &fstest.MapFile{Data: []byte("x")} }
	lib := fstest.MapFS{
		"movies/Test Actor A/Big Buck Bunny.mp4":         f(),
		"movies/Test Actor A/Sintel.mkv":                 f(),
		"movies/Test Actor A/poster.jpg":                 f(),
		"movies/Test Actor B/Extras/Tears of Steel.webm": f(),
		"movies/Loose Clip.mp4":                          f(),
		"movies/.DS_Store":                               f(),
		"movies/Test Actor A/._Sintel.mkv":               f(),
		"comics/Zero Padded/001.jpg":                     f(),
		"comics/Zero Padded/002.jpg":                     f(),
		"comics/Zero Padded/003.jpg":                     f(),
		"comics/Zero Padded/._003.jpg":                   f(),
		"comics/Zero Padded/scans/x.jpg":                 f(),
		"comics/Empty Folder":                            &fstest.MapFile{Mode: fs.ModeDir | 0o755},
		"comics/loose.png":                               f(),
		"notes.txt":                                      f(),
		".hidden/x.mp4":                                  f(),
	}
	for i := 1; i <= 10; i++ {
		lib["comics/Sample Comic/page-"+strconv.Itoa(i)+".png"] = f()
	}
	return lib
}

func itoa(i int) string {
	return strings.TrimSpace(strings.Repeat(" ", 0) + string(rune('0'+i/10%10)) + string(rune('0'+i%10)))[boolInt(i < 10):]
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func byTitle(ms []media.Media) map[string]media.Media {
	out := map[string]media.Media{}
	for _, m := range ms {
		out[m.Title] = m
	}
	return out
}

func TestScanLibraryShape(t *testing.T) {
	res, err := Scan(context.Background(), library())
	if err != nil {
		t.Fatal(err)
	}
	got := byTitle(res.Media)

	var titles []string
	for k := range got {
		titles = append(titles, k)
	}
	slices.Sort(titles)
	want := []string{"Big Buck Bunny", "Loose Clip", "Sample Comic", "Sintel", "Tears of Steel", "Zero Padded"}
	if !slices.Equal(titles, want) {
		t.Fatalf("titles = %v; want %v", titles, want)
	}

	actor := func(title string) string {
		m := got[title]
		if len(m.Actors) == 0 {
			return ""
		}
		if m.Actors[0].Source != media.ActorFromFolder || len(m.Actors) != 1 {
			t.Errorf("%s actors = %+v", title, m.Actors)
		}
		return m.Actors[0].Name
	}
	if a := actor("Big Buck Bunny"); a != "Test Actor A" {
		t.Errorf("BBB actor = %q", a)
	}
	if a := actor("Tears of Steel"); a != "Test Actor B" {
		t.Errorf("nested actor = %q", a)
	}
	if a := actor("Loose Clip"); a != "" {
		t.Errorf("loose clip actor = %q", a)
	}
	if got["Sintel"].MimeType != "video/x-matroska" {
		t.Errorf("mkv mime = %q", got["Sintel"].MimeType)
	}

	sample := got["Sample Comic"]
	if sample.Kind != media.KindComic || sample.Comic.PageCount != 10 {
		t.Fatalf("sample comic = %+v", sample)
	}
	if sample.Comic.Pages[1] != "page-2.png" || sample.Comic.Pages[9] != "page-10.png" {
		t.Errorf("page order = %v", sample.Comic.Pages)
	}
	if zp := got["Zero Padded"]; zp.Comic.PageCount != 3 || zp.SizeBytes != 3 || len(zp.Actors) != 0 {
		t.Errorf("zero padded = %+v", zp)
	}

	joined := strings.Join(res.Warnings, "\n")
	for _, w := range []string{"notes.txt: not under", "comics/Empty Folder: no images", "comics/Zero Padded/scans: folders inside"} {
		if !strings.Contains(joined, w) {
			t.Errorf("missing warning %q in:\n%s", w, joined)
		}
	}
	if strings.Contains(joined, "DS_Store") || strings.Contains(joined, ".hidden") {
		t.Errorf("hidden entries warned:\n%s", joined)
	}
}

func TestScanAnime(t *testing.T) {
	f := &fstest.MapFile{Data: []byte("x")}
	res, err := Scan(context.Background(), fstest.MapFS{"anime/Moon Harbour/Season 1/01.mkv": f, "anime/Moon Harbour/poster.jpg": f,
		"anime/One Off.mp4": f, "movies/A/anime/Film.mp4": f})
	if err != nil || !res.HasLibrary || len(res.Media) != 3 || len(res.Warnings) != 0 {
		t.Fatalf("%+v, %v", res, err)
	}
	got := byTitle(res.Media)
	if e := got["01"]; !e.Anime || e.Kind != media.KindVideo || len(e.Actors) != 1 || e.Actors[0].Name != "Moon Harbour" {
		t.Errorf("episode = %+v", e)
	}
	if o := got["One Off"]; !o.Anime || len(o.Actors) != 0 {
		t.Errorf("one-off = %+v", o)
	}
	if m := got["Film"]; m.Anime || m.Actors[0].Name != "A" {
		t.Errorf("film = %+v", m)
	}
}

func TestStableIDs(t *testing.T) {
	a, _ := Scan(context.Background(), library())
	b, _ := Scan(context.Background(), library())
	ga, gb := byTitle(a.Media), byTitle(b.Media)
	for title, m := range ga {
		if gb[title].ID != m.ID || m.ID != media.IDFor(m.RelPath) {
			t.Errorf("%s: unstable id", title)
		}
	}
}

func TestCancelledScanStops(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	big := fstest.MapFS{}
	for i := 0; i < 500; i++ {
		big["movies/a/"+strconv.Itoa(i)+".mp4"] = &fstest.MapFile{}
	}
	if _, err := Scan(ctx, big); err == nil {
		t.Fatal("cancelled scan returned no error")
	}
}
