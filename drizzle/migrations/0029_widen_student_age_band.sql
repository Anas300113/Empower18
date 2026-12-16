-- The existing onboarding option "Prefer not to say" requires 17 characters.
ALTER TABLE student_profiles ALTER COLUMN age_band TYPE varchar(32);
