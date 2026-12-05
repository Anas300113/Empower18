-- Reconcile legacy rows that were marked published before the canonical URL,
-- application URL and review-date gates existed. Keep the records for review,
-- but make them ineligible for the public catalogue until the next safe sync.
UPDATE public.opportunities AS o
SET
  status = 'pending_review'::public.opportunity_status,
  is_published = false,
  verified_by = NULL,
  verified_at = NULL,
  verification_evidence = NULL,
  auto_published_at = NULL,
  next_review_at = NULL,
  updated_at = now()
WHERE o.status = 'published'::public.opportunity_status
  AND o.is_published = true
  AND (
    o.canonical_url IS NULL
    OR o.external_application_url IS NULL
    OR o.verified_at IS NULL
    OR o.verification_evidence IS NULL
    OR o.next_review_at IS NULL
    OR o.next_review_at < now()
  );
