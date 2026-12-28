-- Actors ↔ videos, many-to-many. source says who owns each link (ADR 013): 'folder' links are
-- re-synced by every scan; 'manual' links are the user's and a scan never touches them.
create table actors (
    id   bigint generated always as identity primary key,
    name text not null unique check (length(name) between 1 and 400)
);

create table media_actors (
    media_id bigint not null references media (id) on delete cascade,
    actor_id bigint not null references actors (id) on delete cascade,
    source   text   not null check (source in ('folder', 'manual')),
    primary key (media_id, actor_id)
);

-- The primary key serves "actors of a video"; this serves "videos of an actor" (?actor=, counts).
create index media_actors_actor on media_actors (actor_id);
