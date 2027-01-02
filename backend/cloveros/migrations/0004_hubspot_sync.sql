-- Separate, read-only mirrors. Never mutate manual CloverOS records.
CREATE TABLE hubspot_sync_settings (
 owner TEXT PRIMARY KEY NOT NULL, config TEXT NOT NULL DEFAULT '{}',
 revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE hubspot_sync_sources (
 owner TEXT NOT NULL, kind TEXT NOT NULL, credential_tag TEXT NOT NULL,
 revision INTEGER NOT NULL, live_generation TEXT, live_at TEXT, live_count INTEGER,
 pending_generation TEXT, pending_cursor TEXT, pending_pages INTEGER NOT NULL DEFAULT 0,
 lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0, attempt_at TEXT, error TEXT,
 PRIMARY KEY(owner,kind)
);
CREATE TABLE hubspot_sync_records (
 owner TEXT NOT NULL, kind TEXT NOT NULL, generation TEXT NOT NULL, source_id TEXT NOT NULL,
 data TEXT NOT NULL, month TEXT, amount REAL, currency TEXT, outcome TEXT,
 PRIMARY KEY(owner,kind,generation,source_id)
);
CREATE INDEX hubspot_sync_month ON hubspot_sync_records(owner,kind,generation,month,outcome,currency);
