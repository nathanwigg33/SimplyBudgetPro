-- When an alert was first seen, so read ones can clear themselves a few days later.
ALTER TABLE alerts ADD COLUMN read_at INTEGER;
