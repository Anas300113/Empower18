-- A takedown is attached to the canonical listing identity and survives every source sync.
ALTER TABLE opportunities
  ADD COLUMN takedown_suppressed_at timestamptz,
  ADD COLUMN takedown_suppression_reason text;
