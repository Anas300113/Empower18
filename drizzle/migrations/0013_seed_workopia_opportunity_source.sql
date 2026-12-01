-- Provision the approved Workopia snapshot as the active automated source.
-- The connector uses a fixed allow-listed GitHub host and stores no credential.
INSERT INTO public.opportunity_sources (
  name, organisation, type, official_url, connector_id,
  auth_required, permitted_use, terms_of_service_url, retrieval_schedule,
  rate_limit, source_authority, manual_only, legitimate_empty_allowed,
  minimum_feed_count, minimum_retention_percent, is_active
)
SELECT
  'Workopia UK Graduate Jobs', 'Workopia', 'api'::public.source_type,
  'https://github.com/workopia/UK-Graduate-Jobs', 'workopia',
  false,
  'Public Workopia listings may be used for opportunity discovery; each listing requires administrator verification before publication.',
  'https://github.com/workopia/UK-Graduate-Jobs', 'daily',
  '30 requests/minute', 'provider', false, false,
  1, 50, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.opportunity_sources WHERE connector_id = 'workopia'
);

UPDATE public.opportunity_sources
SET
  is_active = true,
  manual_only = false,
  legitimate_empty_allowed = false,
  minimum_feed_count = 1,
  minimum_retention_percent = 50,
  updated_at = now()
WHERE connector_id = 'workopia';

-- GOV.UK remains retained for historical records and immutable migration history,
-- but is explicitly disabled until its provider contract and credentials are
-- re-approved by an administrator.
UPDATE public.opportunity_sources
SET is_active = false, updated_at = now()
WHERE connector_id = 'govuk';
