ALTER TABLE public.opportunity_sources
  ADD CONSTRAINT opportunity_sources_workopia_manual_only_check
  CHECK (connector_id IS DISTINCT FROM 'workopia' OR manual_only IS TRUE);
