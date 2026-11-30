# Empower18 P0 implementation report

## Scope

This local, uncommitted pass advances the existing Empower18 repository toward safer opportunity operations for young people aged 16–18 in Warwickshire. It preserves the existing React/Vite, tRPC, Drizzle/PostgreSQL, Supabase Auth, RLS, connector, and admin authorization architecture.

No commit, push, merge, deployment, production-data write, migration application, maintenance request, or remote repository change was performed.

## Implemented

- Added additive schema support for source safety thresholds, manual-only sources, persistent synchronization runs, and verification history.
- Added `0012_p0_opportunity_safety.sql`; it remains unapplied.
- Added persistent sync-run status, correlation IDs, page/count diagnostics, safety decisions, bounded warnings/errors, and redaction of diagnostic secrets.
- Ensured manual sources and sources without connectors are recorded as `skipped` and are never sent to an automated connector.
- Added empty-feed, minimum-count, and retention-threshold safeguards that return `rejected_for_safety` and avoid destructive closure.
- Restricted closure reconciliation to completed, safety-approved traversals; closed records have verification cleared.
- Added material listing, source, and employer-change invalidation of verification and publication state.
- Added safe lifecycle controls: paused records can only return to `pending_review`, not directly to `published`; pause and reactivation clear prior verification as appropriate.
- Added admin procedures for opportunity detail/history, safe reactivation, connector metadata, sync history/detail, and actor-attributed source synchronization.
- Added admin UI fields for source, source listing ID, canonical URL, evidence, and next review date.
- Added admin UI actions for pause, reactivation-for-review, active-source sync, manual-only connector status, and persistent sync diagnostics.
- Added focused regression coverage for manual-source classification, paused lifecycle rules, and admin-only history/sync access.

## Validation

- `pnpm check`: passed.
- `pnpm test -- --run`: passed — 60 tests passed, 11 skipped; 12 files passed, 2 RLS files skipped.
- Focused connector/authorization tests: passed — 60 tests passed, 11 skipped in the repository test invocation.
- `pnpm build`: passed. Existing non-fatal third-party Zod annotation warnings remain.
- `git diff --check`: passed.
- Changed-code scan found no embedded credentials. The only matching diagnostic code is the intentional redaction regex.

## Assumptions

- Existing database objects, role helper functions, and enum/table naming in the repository match the migration baseline.
- Administrators remain the only application actors allowed to configure sources, inspect diagnostics/history, and transition opportunities.
- Manual-source content is reviewed and maintained through the admin workflow rather than automated ingestion.

## Method

The implementation was made in small repository-local patches, followed by TypeScript checking, focused tests, the complete test suite, production build, migration inspection, status/diff review, and secret-pattern review. No database or external service was contacted for this implementation pass.

## Confidence

High for compile-time integration, existing test compatibility, admin authorization boundaries, lifecycle transition rules, and local build integrity. Moderate for database deployment compatibility because the additive migration was inspected but deliberately not applied to a database.

## Failure modes and remaining work

- The migration must be applied and verified in a controlled non-production environment before production use; it has not been applied here.
- Provider terms/licensing, privacy/legal review, retention policy, accessibility review, physical-device testing, pilot approval, named safeguarding ownership, and escalation approval remain human-governance dependencies and are not fabricated by this pass.
- Connector payloads and provider availability remain external failure points; sync runs now preserve bounded, redacted diagnostics and safety decisions for review.
- Full end-to-end database/RLS execution requires a configured test database and was not simulated by writing production data.
