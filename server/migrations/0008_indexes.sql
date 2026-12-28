-- Indexes for keyset pagination and search, chosen from bench/ measurements (ADR 009).
-- Each matches an ORDER BY + row comparison the list query uses, so a page is an index seek
-- plus LIMIT rows, however deep it is. Partial on visible rows: missing items are never listed.

-- All kinds, by title (0001 already covers kind + title).
create index media_visible_title on media (lower(title), id) where missing_since is null;
-- Recently added, all kinds and per kind (Home's row, sort=recent).
create index media_visible_recent on media (added_at, id) where missing_since is null;
create index media_visible_kind_recent on media (kind, added_at, id) where missing_since is null;

-- Title search (?q=): ILIKE '%x%' can't use a btree; trigrams can. pg_trgm is a trusted
-- extension (PostgreSQL 13+), so the database owner can create it.
create extension if not exists pg_trgm;
create index media_title_trgm on media using gin (title gin_trgm_ops) where missing_since is null;
