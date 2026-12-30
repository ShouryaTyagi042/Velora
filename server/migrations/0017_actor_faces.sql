-- The frame the owner chose as an actor's picture while watching: which video, and how far in. Apart
-- from actor_portraits, which says whose clips play on their page. No row: that video's thumbnail.
-- path is the generated picture in the cache; at_ms is what it takes to make it again.
create table actor_faces (
    owner_id bigint  not null references users (id) on delete cascade,
    actor_id bigint  not null references actors (id) on delete cascade,
    media_id bigint  not null references media (id) on delete cascade,
    at_ms    bigint  not null check (at_ms >= 0),
    path     text    not null,
    primary key (owner_id, actor_id)
);
create index actor_faces_media on actor_faces (media_id);
