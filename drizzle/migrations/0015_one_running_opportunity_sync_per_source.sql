CREATE UNIQUE INDEX IF NOT EXISTS "opportunity_sync_runs_one_running_per_source_idx"
  ON "opportunity_sync_runs" ("source_id")
  WHERE "status" = 'running';
***
