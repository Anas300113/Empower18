ALTER TABLE public.opportunity_sources
  ADD COLUMN IF NOT EXISTS approved_domains text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS approved_recruitment_provider_domains text[] NOT NULL DEFAULT '{}';
