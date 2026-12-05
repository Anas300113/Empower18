-- Workopia has no recorded written republishing permission. Keep its source
-- metadata for traceability, but disable sync and close its affected listings so
-- they cannot be republished until permission evidence is recorded.
UPDATE public.opportunity_sources
SET
  is_active = false,
  manual_only = true,
  auto_publish_enabled = false,
  updated_at = now()
WHERE connector_id = 'workopia';

UPDATE public.opportunities AS o
SET
  status = 'closed'::public.opportunity_status,
  is_published = false,
  verified_by = NULL,
  verified_at = NULL,
  verification_evidence = NULL,
  auto_published_at = NULL,
  next_review_at = NULL,
  updated_at = now()
FROM public.opportunity_sources AS s
WHERE o.source_id = s.id
  AND s.connector_id = 'workopia'
  AND o.status IN (
    'draft'::public.opportunity_status,
    'pending_review'::public.opportunity_status,
    'published'::public.opportunity_status,
    'paused'::public.opportunity_status
  );
