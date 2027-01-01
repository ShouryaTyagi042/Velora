-- Videos from <username>/anime/<series>/. They are videos in every way (kind stays 'video'), listed
-- apart from the others; the folder's name is stored where a film's actor is.
alter table media add column anime boolean not null default false;

-- What sorting by title compares: media.SortTitle, in which 2 comes before 10 and the seasons of a
-- series stay together. Every scan writes it, and there is one at every start; until then, as before.
alter table media add column sort_title text not null default '';
update media set sort_title = lower(title);
drop index media_visible_kind_title;
drop index media_visible_title;
create index media_visible_kind_title on media (owner_id, kind, sort_title, id) where missing_since is null;
create index media_visible_title on media (owner_id, sort_title, id) where missing_since is null;
