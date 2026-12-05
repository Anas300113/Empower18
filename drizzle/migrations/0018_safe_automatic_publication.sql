-- Safe automatic publication for explicitly authorised sources only.
-- No source is enabled by this migration; an administrator must record written
-- republishing permission before enabling auto_publish_enabled.

ALTER TABLE public.opportunity_sources
  ADD COLUMN IF NOT EXISTS republishing_permission_evidence text,
  ADD COLUMN IF NOT EXISTS auto_publish_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_publish_review_days integer NOT NULL DEFAULT 14;

ALTER TABLE public.opportunities
  ADD COLUMN IF NOT EXISTS auto_published_at timestamptz;

ALTER TABLE public.opportunity_sources
  ADD CONSTRAINT opportunity_sources_auto_publish_review_days_check
  CHECK (auto_publish_review_days BETWEEN 1 AND 90);

CREATE INDEX IF NOT EXISTS opportunities_auto_published_at_idx
  ON public.opportunities(auto_published_at);

COMMENT ON COLUMN public.opportunity_sources.auto_publish_enabled IS
  'Enables deterministic automatic publication only when written republishing permission evidence is present.';
COMMENT ON COLUMN public.opportunity_sources.republishing_permission_evidence IS
  'Recorded permission, licence or official terms evidence supporting republication.';
COMMENT ON COLUMN public.opportunities.auto_published_at IS
  'Set when the deterministic source gate published this record without a per-record administrator action.';
