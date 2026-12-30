CREATE TABLE cricket_office (owner TEXT PRIMARY KEY NOT NULL, office TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE cricket_import (owner TEXT NOT NULL, digest TEXT NOT NULL, office TEXT NOT NULL, exported TEXT NOT NULL, start_day TEXT NOT NULL, end_day TEXT NOT NULL, imported TEXT NOT NULL, totals TEXT NOT NULL, rows_count INTEGER NOT NULL, shifts_count INTEGER NOT NULL, PRIMARY KEY(owner,digest));
--> statement-breakpoint
CREATE TABLE cricket_day (owner TEXT NOT NULL, day TEXT NOT NULL, exported TEXT NOT NULL, digest TEXT NOT NULL, shifts_available INTEGER NOT NULL, provisional INTEGER NOT NULL, PRIMARY KEY(owner,day));
--> statement-breakpoint
CREATE TABLE cricket_activity (owner TEXT NOT NULL, day TEXT NOT NULL, employee TEXT NOT NULL, campaign TEXT NOT NULL, metrics TEXT NOT NULL, PRIMARY KEY(owner,day,employee,campaign));
--> statement-breakpoint
CREATE TABLE cricket_shift (owner TEXT NOT NULL, day TEXT NOT NULL, employee TEXT NOT NULL, starts INTEGER NOT NULL, seconds INTEGER NOT NULL, PRIMARY KEY(owner,day,employee));
--> statement-breakpoint
CREATE TABLE cricket_dimension (owner TEXT NOT NULL, kind TEXT NOT NULL, source_id TEXT NOT NULL, metadata TEXT NOT NULL, exported TEXT NOT NULL, target_id TEXT, PRIMARY KEY(owner,kind,source_id));
--> statement-breakpoint
CREATE TABLE cricket_catalog (owner TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL, PRIMARY KEY(owner,kind,id));
