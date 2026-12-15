ALTER TABLE public.opportunity_sources
  ADD COLUMN IF NOT EXISTS rights_holder_name varchar(255),
  ADD COLUMN IF NOT EXISTS permission_evidence_reference text,
  ADD COLUMN IF NOT EXISTS permission_granted_at timestamptz;
