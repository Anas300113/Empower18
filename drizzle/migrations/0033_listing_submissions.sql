CREATE TABLE public.listing_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origin varchar(12) NOT NULL CHECK (origin IN ('employer','partner')),
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  contact_email varchar(254),
  permission_confirmed boolean NOT NULL CHECK (permission_confirmed),
  source_id uuid REFERENCES public.opportunity_sources(id),
  opportunity_id uuid UNIQUE REFERENCES public.opportunities(id),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((origin = 'employer' AND contact_email IS NOT NULL)
    OR (origin = 'partner' AND contact_email IS NULL AND status = 'verified')),
  CHECK ((status = 'pending' AND reviewed_at IS NULL AND opportunity_id IS NULL)
    OR (status = 'verified' AND reviewed_at IS NOT NULL AND source_id IS NOT NULL AND opportunity_id IS NOT NULL)
    OR (status = 'rejected' AND reviewed_at IS NOT NULL AND rejection_reason IS NOT NULL AND opportunity_id IS NULL))
);
--> statement-breakpoint
CREATE INDEX listing_submissions_queue ON public.listing_submissions (status, created_at);
--> statement-breakpoint
ALTER TABLE public.listing_submissions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.listing_submissions FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.listing_submissions TO authenticated;
--> statement-breakpoint
CREATE POLICY listing_submissions_admin ON public.listing_submissions FOR SELECT TO authenticated
  USING (public.has_current_user_role('admin'::public.user_role));
