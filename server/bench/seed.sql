-- 100k media rows (90% videos) for each of two accounts, 300 actors, one folder actor per
-- video, for bench/listbench (which lists as 'bench'; 'other' is there so every query has to
-- skip another account's rows, as it would in a shared library: ADR 016).
-- Titles combine word lists so search terms are realistic and spread out.
insert into users (username, password_hash) values ('bench', 'x'), ('other', 'x');

with words as (
  select array['lost','harbor','silent','red','night','river','golden','last','iron','winter',
               'city','dream','shadow','north','glass','storm','paper','summer','hidden','echo'] w
)
insert into media (owner_id, fingerprint, kind, title, rel_path, mime_type, size_bytes, mod_time, added_at, last_seen_at)
select u.id, md5(u.username || i::text),
       case when i % 10 = 0 then 'comic' else 'video' end,
       initcap(w[1 + (i * 7) % 20] || ' ' || w[1 + (i * 13) % 20] || ' ' || i),
       u.username || '/movies/x/' || i || '.mp4', 'video/mp4', 1000000 + i, now(),
       now() - (i || ' minutes')::interval, now()
from users u, generate_series(1, 100000) i, words
where u.username in ('bench', 'other');

insert into comic_metadata (media_id, page_count, pages)
select id, 3, array['1.jpg','2.jpg','3.jpg'] from media where kind = 'comic';

insert into actors (name) select 'Actor ' || lpad(i::text, 3, '0') from generate_series(1, 300) i;

insert into media_actors (media_id, actor_id, source)
select m.id, 1 + m.id % 300, 'folder' from media m where m.kind = 'video';

analyze;
