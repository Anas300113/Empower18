-- Separate consent for a future opportunity-catalogue go-live email.
-- This is not a delivery switch and does not change email_enabled.
ALTER TABLE notification_preferences
  ADD COLUMN opportunity_go_live_opt_in boolean NOT NULL DEFAULT false;
