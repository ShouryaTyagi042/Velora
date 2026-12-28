-- 100k media rows (90% videos), 300 actors, one folder actor per video, for bench/listbench.
-- Titles combine word lists so search terms are realistic and spread out.
with words as (
  select array['lost','harbor','silent','red','night','river','golden','last','iron','winter',
               'city','dream','shadow','north','glass','storm','paper','summer','hidden','echo'] w
)
insert into media (fingerprint, kind, title, rel_path, mime_type, size_bytes, mod_time, added_at, last_seen_at)
select md5(i::text),
       case when i % 10 = 0 then 'comic' else 'video' end,
       initcap(w[1 + (i * 7) % 20] || ' ' || w[1 + (i * 13) % 20] || ' ' || i),
       'movies/x/' || i || '.mp4', 'video/mp4', 1000000 + i, now(),
       now() - (i || ' minutes')::interval, now()
from generate_series(1, 100000) i, words;

insert into comic_metadata (media_id, page_count, pages)
select id, 3, array['1.jpg','2.jpg','3.jpg'] from media where kind = 'comic';

insert into actors (name) select 'Actor ' || lpad(i::text, 3, '0') from generate_series(1, 300) i;

insert into media_actors (media_id, actor_id, source)
select m.id, 1 + m.id % 300, 'folder' from media m where m.kind = 'video';

analyze;
