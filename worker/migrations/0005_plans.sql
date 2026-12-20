-- Plans: Basic / Pro, a 7-day Pro trial, and free ("comp") accounts.
ALTER TABLE users ADD COLUMN plan TEXT;            -- 'basic' | 'pro' once paid (set by Stripe later)
ALTER TABLE users ADD COLUMN plan_until INTEGER;   -- paid through (ms); NULL = no end
ALTER TABLE users ADD COLUMN trial_ends_at INTEGER; -- set the first time we see them after plans go live
ALTER TABLE users ADD COLUMN comp INTEGER NOT NULL DEFAULT 0; -- 1 = free Pro (owner, testers)

-- App-wide settings. plans_live = '1' turns plans on (until then everyone has Pro).
CREATE TABLE IF NOT EXISTS app_config (k TEXT PRIMARY KEY, v TEXT NOT NULL);
INSERT OR IGNORE INTO app_config (k, v) VALUES ('plans_live', '0');
