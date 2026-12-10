CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
