-- Reference migration for the Mana Legends async multiplayer tables.
-- The Pages Function runs the same statements with CREATE TABLE IF NOT EXISTS.
-- Binding: MANA_DB (production deep-cuts-mana-legends, preview deep-cuts-mana-legends-preview).

CREATE TABLE IF NOT EXISTS mana_players (
  id TEXT PRIMARY KEY,
  display_name TEXT,
  best_round INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mana_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  round INTEGER NOT NULL,
  level INTEGER NOT NULL,
  board_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS mana_snapshots_bucket
  ON mana_snapshots (round, level, created_at);

CREATE TABLE IF NOT EXISTS mana_matches (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  seed INTEGER NOT NULL,
  round INTEGER NOT NULL,
  level INTEGER NOT NULL,
  opponent_player_id TEXT NOT NULL,
  opponent_name TEXT NOT NULL,
  opponent_board_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  verified_winner TEXT,
  verified_at INTEGER
);

CREATE INDEX IF NOT EXISTS mana_matches_player
  ON mana_matches (player_id, created_at);

CREATE TABLE IF NOT EXISTS mana_rate (
  key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
