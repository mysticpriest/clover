CREATE TABLE clover_users (
 email TEXT PRIMARY KEY NOT NULL COLLATE NOCASE,
 name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('owner','admin')),
 password_hash TEXT NOT NULL,
 must_rotate INTEGER NOT NULL DEFAULT 1 CHECK(must_rotate IN (0,1)),
 credential_version INTEGER NOT NULL DEFAULT 1,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);
--> statement-breakpoint
CREATE TABLE clover_sessions (
 token_digest TEXT PRIMARY KEY NOT NULL,
 email TEXT NOT NULL REFERENCES clover_users(email) ON DELETE CASCADE,
 credential_version INTEGER NOT NULL,
 expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX clover_sessions_email ON clover_sessions(email);
--> statement-breakpoint
CREATE INDEX clover_sessions_expiry ON clover_sessions(expires);
--> statement-breakpoint
CREATE TABLE clover_auth_rate (
 key TEXT PRIMARY KEY NOT NULL,
 bucket INTEGER NOT NULL,
 hits INTEGER NOT NULL
);
