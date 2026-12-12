-- Email/push delivery remains unavailable pending explicit safeguarding approval.
UPDATE notification_preferences SET email_enabled = false WHERE email_enabled = true;
ALTER TABLE notification_preferences ALTER COLUMN email_enabled SET DEFAULT false;
