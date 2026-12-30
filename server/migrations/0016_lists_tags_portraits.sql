-- Favourites and Watch later: when the owner put an item on each list, null when it isn't on it.
-- On media, like binned_at, because an item has exactly one owner. A rescan leaves both alone.
alter table media
    add column favorited_at   timestamptz,
    add column watch_later_at timestamptz;
create index media_favorites on media (owner_id, favorited_at desc, id desc) where favorited_at is not null;
create index media_watch_later on media (owner_id, watch_later_at desc, id desc) where watch_later_at is not null;

-- The owner's own categories, on videos and comics alike. "Comedy" and "comedy" are one tag.
create table tags (
    id       bigint generated always as identity primary key,
    owner_id bigint not null references users (id) on delete cascade,
    name     text   not null check (length(name) between 1 and 200)
);
create unique index tags_owner_name on tags (owner_id, lower(name));

create table media_tags (
    media_id bigint not null references media (id) on delete cascade,
    tag_id   bigint not null references tags (id) on delete cascade,
    primary key (media_id, tag_id)
);
create index media_tags_tag on media_tags (tag_id);

-- The video whose thumbnail the owner chose to stand for an actor. No row: chosen automatically.
create table actor_portraits (
    owner_id bigint not null references users (id) on delete cascade,
    actor_id bigint not null references actors (id) on delete cascade,
    media_id bigint not null references media (id) on delete cascade,
    primary key (owner_id, actor_id)
);
create index actor_portraits_media on actor_portraits (media_id);
