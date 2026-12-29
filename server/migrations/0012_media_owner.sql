-- Media belongs to an account (ADR 016): the library root holds one folder per user,
-- <root>/<username>/movies/… and <root>/<username>/comics/…, and a user sees only their own.
--
-- Rows from the single-library layout (<root>/movies/…) have no owner, and their paths stop
-- existing once the files move into a user's folder. They are deleted, with their metadata,
-- actor links, progress and shorts (all cascade); the next scan rebuilds the library from the
-- new layout, and the cache cleanup job removes the orphaned thumbnails and clips. This is the
-- one migration that deletes media rows; ADR 004's "never delete" holds again from here on.
delete from media;

alter table media add column owner_id bigint not null references users (id) on delete cascade;

-- The list indexes (0001, 0008) now lead with the owner: every list is one user's.
drop index media_visible_kind_title;
drop index media_visible_title;
drop index media_visible_recent;
drop index media_visible_kind_recent;
create index media_visible_kind_title on media (owner_id, kind, lower(title), id) where missing_since is null;
create index media_visible_title on media (owner_id, lower(title), id) where missing_since is null;
create index media_visible_recent on media (owner_id, added_at, id) where missing_since is null;
create index media_visible_kind_recent on media (owner_id, kind, added_at, id) where missing_since is null;
-- media_title_trgm stays as it is: a trigram GIN can't lead with a bigint without btree_gin,
-- and a search's matches are filtered to the owner afterwards.
