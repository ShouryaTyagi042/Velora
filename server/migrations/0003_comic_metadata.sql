-- A comic's ordered pages, from the scan. The array is the order: natural-sorted filenames.
create table comic_metadata (
    media_id   bigint primary key references media (id) on delete cascade,
    page_count int    not null check (page_count > 0),
    pages      text[] not null,
    check (cardinality(pages) = page_count)
);
