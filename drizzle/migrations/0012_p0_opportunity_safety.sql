-- Empower18 P0 opportunity safety and diagnostics.
-- Additive and reversible in application behavior: no existing rows are deleted.

DO $$ BEGIN
  CREATE TYPE public.sync_run_status AS ENUM
    ('running','success','partial','failed','rejected_for_safety','skipped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_event AS ENUM
    ('verified','published','invalidated','paused','reactivation_requested','closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.opportunity_sources
  ADD COLUMN IF NOT EXISTS manual_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS legitimate_empty_allowed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS minimum_feed_count integer,
  ADD COLUMN IF NOT EXISTS minimum_retention_percent integer;

UPDATE public.opportunity_sources
SET manual_only = true
WHERE type = 'manual' OR connector_id IS NULL;

CREATE TABLE IF NOT EXISTS public.opportunity_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid REFERENCES public.opportunity_sources(id) ON DELETE SET NULL,
  initiated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  correlation_id varchar(128),
  status public.sync_run_status NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  fetched_count integer NOT NULL DEFAULT 0,
  inserted_count integer NOT NULL DEFAULT 0,
  updated_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  closed_count integer NOT NULL DEFAULT 0,
  error_count integer NOT NULL DEFAULT 0,
  pages_fetched integer NOT NULL DEFAULT 0,
  safety_decision varchar(64),
  safety_reason varchar(2000),
  warnings jsonb,
  errors jsonb
);
CREATE INDEX IF NOT EXISTS opportunity_sync_runs_source_started_idx
  ON public.opportunity_sync_runs(source_id, started_at);
CREATE INDEX IF NOT EXISTS opportunity_sync_runs_status_idx
  ON public.opportunity_sync_runs(status);
CREATE INDEX IF NOT EXISTS opportunity_sync_runs_correlation_idx
  ON public.opportunity_sync_runs(correlation_id);

CREATE TABLE IF NOT EXISTS public.opportunity_verification_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event public.verification_event NOT NULL,
  reason varchar(2000),
  evidence_snapshot text,
  source_id uuid,
  canonical_url varchar(1024),
  organisation_snapshot jsonb,
  material_fields jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS opportunity_verification_history_opportunity_idx
  ON public.opportunity_verification_history(opportunity_id, created_at);

ALTER TABLE public.opportunity_sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunity_verification_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS opportunity_sync_runs_admin_policy ON public.opportunity_sync_runs;
CREATE POLICY opportunity_sync_runs_admin_policy ON public.opportunity_sync_runs
  FOR ALL TO authenticated
  USING (public.has_current_user_role('admin'::public.user_role))
  WITH CHECK (public.has_current_user_role('admin'::public.user_role));

DROP POLICY IF EXISTS opportunity_verification_history_admin_policy ON public.opportunity_verification_history;
CREATE POLICY opportunity_verification_history_admin_policy ON public.opportunity_verification_history
  FOR ALL TO authenticated
  USING (public.has_current_user_role('admin'::public.user_role))
  WITH CHECK (public.has_current_user_role('admin'::public.user_role));

ALTER TABLE public.opportunity_sources
  ADD CONSTRAINT opportunity_sources_minimum_feed_count_check
  CHECK (minimum_feed_count IS NULL OR minimum_feed_count >= 0);
ALTER TABLE public.opportunity_sources
  ADD CONSTRAINT opportunity_sources_minimum_retention_percent_check
  CHECK (minimum_retention_percent IS NULL OR (minimum_retention_percent BETWEEN 0 AND 100));
