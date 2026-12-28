package postgres

// truncateAll empties every data table and resets identities; used by tests.
const truncateAll = `truncate media, actors, users restart identity cascade`
