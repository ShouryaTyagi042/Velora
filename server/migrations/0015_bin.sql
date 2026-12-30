-- The bin: a binned video is hidden everywhere but the bin until it is restored or deleted for
-- good (file and row). A rescan still sees the file and leaves binned_at alone.
alter table media add column binned_at timestamptz;
create index media_bin on media (owner_id, binned_at desc, id desc) where binned_at is not null;
