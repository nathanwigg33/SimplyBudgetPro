-- Each account's reminder settings (JSON), copied out of the budget when it's saved, so the hourly
-- check can skip accounts with nothing to do without opening their budget. NULL = not copied yet.
ALTER TABLE user_data ADD COLUMN notify TEXT;
