ALTER TABLE "opportunities"
  ADD COLUMN IF NOT EXISTS "classification_needs_review" boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "opportunities_classification_review_idx"
  ON "opportunities" ("classification_needs_review")
  WHERE "classification_needs_review" = true;
