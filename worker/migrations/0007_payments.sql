-- Paid plans (Stripe), confirming emails, and a cap on new accounts per connection.
ALTER TABLE users ADD COLUMN stripe_customer TEXT;
ALTER TABLE users ADD COLUMN stripe_sub TEXT;
ALTER TABLE users ADD COLUMN stripe_live INTEGER;               -- 1 = real money, 0 = Stripe's test mode
ALTER TABLE users ADD COLUMN plan_every TEXT;                   -- 'month' | 'year'
ALTER TABLE users ADD COLUMN plan_renews INTEGER;               -- when it renews, or ends if canceled (ms)
ALTER TABLE users ADD COLUMN plan_cancel INTEGER NOT NULL DEFAULT 0; -- 1 = canceled, still paid through plan_renews
ALTER TABLE users ADD COLUMN plan_issue INTEGER NOT NULL DEFAULT 0;  -- 1 = the last payment didn't go through
ALTER TABLE users ADD COLUMN email_ok INTEGER NOT NULL DEFAULT 0;    -- 1 = they opened the link we emailed
UPDATE users SET email_ok = 1; -- everyone from before this existed
CREATE INDEX IF NOT EXISTS users_stripe ON users(stripe_customer);

CREATE TABLE IF NOT EXISTS email_checks (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS email_checks_user ON email_checks(user_id, created_at);

-- New accounts per connection: only a scrambled form of the address is kept, for one day.
CREATE TABLE IF NOT EXISTS signups (ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS signups_ip ON signups(ip_hash, created_at);
