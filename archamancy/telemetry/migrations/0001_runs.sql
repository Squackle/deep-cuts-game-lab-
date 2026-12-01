CREATE TABLE runs (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 run_id TEXT NOT NULL,
 fingerprint TEXT NOT NULL,
 received_at TEXT NOT NULL,
 environment TEXT NOT NULL CHECK(environment IN ('lab','production','preview','development','synthetic','historical')),
 outcome TEXT NOT NULL CHECK(outcome IN ('victory','defeat','endless-complete','abandoned','incomplete')),
 game_version TEXT NOT NULL,
 rules_version TEXT NOT NULL,
 schema_version INTEGER NOT NULL,
 map TEXT NOT NULL,
 mission TEXT,
 difficulty TEXT,
 mode TEXT,
 report TEXT NOT NULL CHECK(json_valid(report)),
 UNIQUE(environment,run_id), UNIQUE(environment,fingerprint)
);
CREATE INDEX runs_received ON runs(received_at);
CREATE INDEX runs_cohort ON runs(environment,rules_version,map,difficulty,seq);
CREATE INDEX runs_mission ON runs(mission,seq);
-- Short-lived aggregate buckets. No player identifiers or network addresses are stored.
CREATE TABLE ingest_windows (
 environment TEXT NOT NULL,
 bucket INTEGER NOT NULL,
 accepted INTEGER NOT NULL,
 PRIMARY KEY(environment,bucket)
) WITHOUT ROWID;
