-- 0011 refused ".." anywhere in rel_path, which also refused ordinary names like "Wait... What.mp4"
-- and failed the whole scan. Only a ".." that is a whole path segment climbs out of the library.
alter table media drop constraint media_rel_path_relative;
alter table media add constraint media_rel_path_relative
    check (rel_path <> '' and left(rel_path, 1) <> '/' and rel_path !~ '(^|/)[.][.](/|$)') not valid;
alter table media validate constraint media_rel_path_relative;
