-- Push notifications and the in-app alerts list

-- Server settings, e.g. the push signing key (made on first use).
CREATE TABLE IF NOT EXISTS push_config (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- One row per phone/browser that said yes to notifications.
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  device TEXT
);
CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id);

-- Every alert made for an account (the bell). The key stops the same alert going out twice.
CREATE TABLE IF NOT EXISTS alerts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dkey TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT,
  created_at INTEGER NOT NULL,
  shown INTEGER NOT NULL DEFAULT 1,
  read INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, dkey)
);
CREATE INDEX IF NOT EXISTS alerts_user_time ON alerts(user_id, created_at);
