# Automatic opportunity publication policy

Empower18 now supports publication without a per-record administrator click, but it does not publish records merely because they appear legitimate. The automatic path is deliberately deterministic and source-scoped because the catalogue serves young people and republishes third-party information.

A source may only be enabled for automatic publication when an administrator has recorded written republishing permission, licence evidence or official terms that clearly support republication. The permission evidence is stored on the source record in `republishing_permission_evidence`. The migration does not enable any existing source automatically.

For an enabled source, each incoming record must have a valid HTTP(S) canonical URL and external application URL, a non-empty title and description, a healthy active source, an explicit valid age range, a Warwickshire district or explicit remote eligibility, a future deadline or expiry, and no unresolved classification review. When these checks pass, the record receives an automatic review date, a machine-generated verification explanation and an `auto_published_at` timestamp. The verification history records a publication event with no administrator actor, so the system does not impersonate a person.

Records that fail any gate remain unpublished or return to pending review. Material changes to a previously published record clear the prior automated marker before the next evaluation. Source deactivation, source configuration changes, pause and closure also clear publication evidence.

Workopia is not enabled for automatic publication. Its source is now disabled and marked manual-only, and its existing open records are closed by migration `0022_block_unauthorised_workopia_republishing.sql`. The source and records remain for audit traceability, but Workopia is removed from the active republishing pipeline until written permission evidence is recorded.

The implementation is in the ingestion pipeline, with schema support in migration `0018_safe_automatic_publication.sql`. Legacy rows that were nominally published without the public-query fields are made non-public and returned to review by `0021_reconcile_legacy_publication.sql`. The mentoring RLS hardening is in `0019_harden_mentoring_rls.sql`. Official career, learning and support resources are seeded in `0020_seed_official_curated_resources.sql` and each seeded resource retains an official URL, source URL, eligibility note and review date.
