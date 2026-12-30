CREATE TABLE clover_workspace (
 owner TEXT PRIMARY KEY NOT NULL,
 data TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 updated TEXT NOT NULL,
 updated_by TEXT NOT NULL
);
