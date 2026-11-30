# Empower18 Production Readiness — Stage A Repository Audit

**Repository:** `https://github.com/Anas300113/Empower18`  
**Audit checkout:** `/tmp/empower18-audit`  
**Commit audited:** `afd45c0` (`main`)  
**Scope:** repository-first, read-only audit. No production data, deployment, commit, push, merge, or external repository mutation was performed.

## Executive assessment

Empower18 has a credible application foundation: React/Vite, Express/tRPC, Drizzle/PostgreSQL, Supabase Auth, role-based server authorization, RLS migrations, student opportunity/application persistence, an admin API, connector ingestion, and scheduled maintenance paths. It is **not yet production-ready for administrative operation or a supervised 16–18 youth pilot**.

The highest-priority findings are:

1. **Critical:** `paused -> published` can reuse prior verification and publication eligibility; reactivation does not force fresh evidence.
2. **Critical:** material employer/organisation changes do not reliably invalidate verification.
3. **High:** active manual sources are not explicitly excluded from automated synchronization.
4. **High:** a non-empty but incomplete feed can close all unseen opportunities for that source.
5. **High:** synchronization history is not persisted; only current source timestamps exist.
6. **High:** the admin UI does not expose the full source, verification, sync, pause/reactivate, and audit workflow.
7. **Critical pilot blocker:** the UI explicitly states that no designated safeguarding owner or approved response process exists.
8. **Critical pilot blocker:** account export and account closure are presented as non-functional settings rows.
9. **High:** notification preferences and notifications are static/local UI state despite persistent schema tables.
10. **High:** no browser E2E, WCAG assessment evidence, or physical-device evidence was found.

## Required implementation matrix

| Requirement | Existing implementation | Evidence/files | Missing work | Risk/severity | Proposed files | Tests required | External decision or approval needed | Classification |
|---|---|---|---|---|---|---|---|---|
| Connector registry | Authoritative registry exists for Greenhouse, Ashby, Lever, GOV.UK and Workopia. Source schema stores connector ID/config/auth metadata. | `server/_core/connectors/registry.ts:20-83,102-121`; `drizzle/schema.ts:255-290`; `drizzle/migrations/0010_opportunity_ingestion_schema.sql:28-40` | Remove duplicated connector allowlists; expose registry capabilities to admin UI; validate connector/source compatibility and required configuration before activation; include Workopia in admin validation. | High operational misconfiguration risk. | `server/_core/connectors/registry.ts`; `server/routers/admin.ts`; `client/src/pages/Platform.tsx`; additive migration only if capability metadata is persisted. | Registry contract tests; admin validation tests; Workopia/GOV.UK source configuration tests. | Confirm which sources/providers are approved and whether their terms permit ingestion/display. | **Partial** |
| Manual source exclusion | Manual source type exists in schema and admin create form. | `drizzle/schema.ts`; `Platform.tsx:2012-2025`; `server/_core/connectors/ingestion.ts:353-385` | Scheduled sync must skip `type='manual'` and sources without a connector using an explicit `manual_only`/`skipped` outcome; manual records remain operable through admin UI. | High; current behavior can report manual sources as connector failures and confuse operations. | `server/_core/connectors/ingestion.ts`; `server/routers/admin.ts`; sync-run schema/migration; admin UI. | Manual source never enters connector execution; manual source remains publishable after evidence review; scheduled sync reports skipped, not failed. | None for implementation; source ownership/process still needs operational agreement. | **Missing/unsafe** |
| Verification editor | Publication validation checks source, canonical URL, evidence, age bounds, expiry/deadline, review date, and healthy source. | `server/db/opportunities.ts:608-635`; `server/routers/admin.ts:157-185`; `Platform.tsx:1733-1738,1780-1783` | Build a real admin detail/editor for source attribution, canonical/external URLs, age eligibility, evidence, review date, and verification status; evidence must be meaningful, not only non-empty. | High; publication review cannot be completed reliably through current UI. | `server/routers/admin.ts`; `server/db/opportunities.ts`; `client/src/pages/Platform.tsx`; verification-history migration/table. | Field validation; publish rejection tests; admin UI journey from draft to verified publish. | Define minimum acceptable evidence standard and who may verify. | **Partial backend / missing UI** |
| Verification history | Current verifier/time/evidence/review fields and generic audit log exist. | `drizzle/schema.ts:330-345`; `server/db/opportunities.ts:484-495,653-657` | Add append-only verification history with evidence snapshot, actor, reason, material fields, invalidation event, and timestamps; expose history to admins. | High auditability and safeguarding risk. | New additive migration/table; `server/db/opportunities.ts`; `server/routers/admin.ts`; admin UI. | History append/read authorization; invalidation entries; no credential or unnecessary personal data. | Decide retention period and whether organisational reviewer sign-off is required. | **Missing** |
| Employer re-verification | Organisation link can be updated transactionally; ingestion detects many listing field changes. | `server/db/opportunities.ts:532-577`; `server/_core/connectors/ingestion.ts:59-97,231-270` | Compare material employer/source/listing fields; clear verifier/evidence/review/publication eligibility on employer, source, canonical URL, or material listing change; return to pending review. | Critical; stale verification may remain attached to changed employer/listing. | `server/db/opportunities.ts`; `server/_core/connectors/ingestion.ts`; verification-history migration. | Employer change invalidates verification; source/canonical/material listing change invalidates; non-material changes do not unnecessarily invalidate. | Define material-change policy with safeguarding/content owner. | **Partial/unsafe** |
| Reactivation safety | Status transitions and pause/close API exist. | `server/db/opportunities.ts:596-659`; `server/routers/admin.ts:263-273`; `Platform.tsx:1974-1987` | Remove direct `paused -> published` without fresh verification, or route reactivation through pending review; clear verification on pause/source deactivation/reactivation; add explicit audited reactivation reason. | Critical. | `server/db/opportunities.ts`; `server/routers/admin.ts`; `client/src/pages/Platform.tsx`; tests. | Pause then reactivation requires review; old evidence cannot publish; source reactivation does not silently restore listings. | Approve final lifecycle/state-machine policy. | **Missing/unsafe** |
| Zero-result and abnormal-feed safeguards | Zero-record guard avoids mass closure only when no IDs are seen. Missing IDs are closed whenever any ID is seen. | `server/_core/connectors/ingestion.ts:286-307,324-349`; `server/_core/connectors/base.ts:64-78` | Add configurable minimum/percentage thresholds, duplicate/schema/completeness checks, legitimate-empty-source setting, safety rejection state, and no destructive closure on suspicious reduction. | High; incomplete feed can mass-close valid listings. | `server/_core/connectors/ingestion.ts`; source config schema/migration; sync-run schema; admin UI. | Empty feed, partial feed, dramatic reduction, duplicate IDs, malformed payload, legitimate empty feed, and provider error cases. | Set per-source thresholds and who can override a safety rejection. | **Partial/unsafe** |
| Sync history | In-memory `SyncResult`; source last-success/last-failure timestamps. | `server/_core/connectors/base.ts:64-78`; `drizzle/schema.ts:272-278`; `server/_core/connectors/ingestion.ts` | Persist each run with source, status, initiator, started/completed times, counts, warnings/errors, safety decision, and correlation ID; add admin list/detail/retry view. Do not store secrets. | High; operations cannot diagnose or prove what happened. | New additive `opportunity_sync_runs` migration/table; ingestion; admin router/UI. | Run lifecycle statuses: running, success, partial, failed, rejected_for_safety, skipped; retry authorization and idempotency. | Retention and redaction policy for errors/logs. | **Missing** |
| Admin source configuration | CRUD procedures and a source registry panel exist. | `server/routers/admin.ts:291-317`; `server/db/opportunities.ts:714-818`; `Platform.tsx:2004-2155` | Add connector selection, endpoint/config validation, credential-reference controls without secret values, health check, active/manual semantics, and source-level sync controls. | High; current UI captures only a subset and permits unsafe activation. | Admin router, registry, Platform admin UI, tests. | Admin RBAC; invalid connector/config rejected; secrets never returned to client. | Provider access/terms/rate limits and named source owner. | **Partial** |
| Admin opportunity operations | Dashboard/list/create/edit/publish/return/close procedures exist; list and source panels render. | `server/routers/admin.ts`; `server/db/opportunities.ts:387-481`; `Platform.tsx:1571-2155` | Complete detail view, evidence editor, pause/reactivate/close controls, bulk safety actions, sync status/history, and audit/history views. | High; complete exit journey is not operable through UI. | `client/src/pages/Platform.tsx`; admin router; supporting DB functions. | Configure → ingest → inspect → verify → publish → pause → reverify → close → history. | Admin operating procedure and approval roles. | **Partial** |
| Safeguarding ownership and escalation | Support UI gives general signposting and explicitly says online reporting is unavailable because no owner/process exists. | `client/src/pages/Platform.tsx:1448-1494` | Name accountable safeguarding owner/backup outside code; document concern intake, emergency escalation, response SLA, record handling, training, and pilot controls; only then implement/enable reporting. | Critical pilot blocker. | Operational policy/docs; if approved, safeguarding route/router/table/UI with strict access and retention. | Access-control, escalation, redaction, audit, and supervised pilot tests. | **Human approval required:** accountable safeguarding lead, organisation, process, and pilot sign-off. | **Blocked** |
| Privacy notice and retention | Privacy/consent language is only a settings placeholder; tables hold youth/profile/application/notification/audit data. | `Platform.tsx:1537-1563`; `drizzle/schema.ts`; no retention jobs/policy found. | Publish reviewed privacy notice, data map, minimisation, retention/deletion schedule, audit/outbox redaction, lawful basis/consent handling, and processor/provider review. | Critical for youth pilot and UK GDPR governance. | `docs/privacy-and-retention.md` plus reviewed UI routes; migrations/jobs only after policy. | Data inventory checks; retention dry-run; no production deletion during development. | **Human approval required:** privacy/legal/organisation review. | **Missing / approval-blocked** |
| Account export | Settings shows a non-interactive “Download your data” row. | `Platform.tsx:1548-1555`; `server/routers/profile.ts:14-85` | Implement authenticated export of profile, student profile, saved items, applications/events/tasks, preferences, notifications, and owned files with safe format and redaction. | High; user control absent. | Profile router/db/export service; UI; tests. | Ownership isolation, completeness, rate limit, expired-link handling, sensitive-field exclusion. | Approve export contents/format and retention of generated files. | **Missing** |
| Account closure | Settings shows a non-interactive “Close your account” row; no closure procedure found. | `Platform.tsx:1556-1563`; `server/routers/profile.ts`; schema foreign keys/RLS migrations. | Implement confirmation, re-authentication where required, anonymisation/deletion policy, Auth deletion, owned-data cleanup, audit preservation, and support/safeguarding exceptions. | Critical; youth account control absent. | Profile router/db; Supabase server helper; additive migration if needed; UI/tests. | Re-auth, idempotency, cascade/anonymisation, audit actor nullability, no cross-user deletion. | **Human approval required:** privacy/safeguarding retention and account-closure policy. | **Missing / approval-blocked** |
| Notification preferences and delivery | Persistent preference/outbox tables and RLS exist; page uses static imported notifications and local toggles; delivery helper is project-owner notification service. | `drizzle/schema.ts:590-646`; `0001_enable_rls.sql:67-74`; `Platform.tsx:1352-1417`; `server/_core/notification.ts` | Add user notification router, durable notification reads/dismissal, preference persistence, preference-aware delivery, retry/error redaction, unsubscribe defaults, and channel consent. | High; preferences currently do not govern delivery. | Notification db/router/service/UI; migration only if fields needed. | Preference persistence, delivery suppression, ownership/RLS, retry, error sanitisation. | Confirm channels, consent wording, provider, and operational owner. | **Partial schema / missing functionality** |
| RLS and role boundaries | RLS enabled for user-owned tables; server checks roles; later migrations correct self-promotion issue. Opportunity/source/org policies are mainly authenticated read policies. | `drizzle/migrations/0001_enable_rls.sql:4-96`; `0007_secure_user_role_policies.sql:24-63`; `server/_core/context.ts`; `server/_core/trpc.ts` | Verify hosted policies, add regression coverage for admin/non-admin/user ownership, document service-key/server bypass boundaries, and review public/authenticated exposure. | High; youth data requires tested isolation. | RLS tests/docs; routers only if gaps found. | Supabase integration tests in isolated test project; negative authorization matrix. | Need non-production Supabase test project/credentials and owner approval. | **Partial / externally unverified** |
| Accessibility and mobile | Skip link, labels, responsive styling, and reduced-motion intentions exist. | `client/src/App.tsx`; `client/src/pages/Platform.tsx`; `client/src/index.css`; `plan.md` | Conduct WCAG 2.2 AA review, keyboard/screen-reader/contrast testing, fix findings, define mobile/device matrix and capture evidence. | High for youth access; currently unverified. | UI files; accessibility test setup/docs. | Automated axe/Lighthouse plus manual keyboard/screen-reader checks; Android/iOS/tablet/desktop evidence. | **Human approval required:** accessibility review and actual device access. | **Partial / unverified** |
| Student end-to-end journey | Auth/onboarding/profile/application procedures and selected server tests exist. | `client/src/pages`; `server/routers/profile.ts`; `server/routers/applications.ts`; `server/*.test.ts` | Add browser E2E from registration/email verification or test account → onboarding → browse/save/apply tracking → notifications/settings → export/closure, including permission and error paths. | High; no evidence of complete student journey. | E2E framework/config/workflow; test fixtures. | Complete journey plus interrupted/error/mobile/accessibility assertions. | Need safe isolated E2E environment and test accounts; do not use production data. | **Partial / missing evidence** |

## Other important findings

- `getAdminOpportunity` exists in the database layer but is not exposed through the admin router or used by the UI (`server/db/opportunities.ts:430-450`).
- Generic audit logs store full before/after opportunity objects (`server/db/opportunities.ts:569-575`), requiring future redaction and retention controls.
- The Workopia GitHub Action commits/pushes a fetched snapshot (`.github/workflows/sync-workopia-listings.yml`), which is a separate GitHub mutation path and should not be required for routine admin operations.
- Expiry is separately scheduled and gated by `OPPORTUNITY_EXPIRY_ENABLED`; this should be included in operational run history and release controls.
- Existing test inventory is server-focused: connector, maintenance, auth/authz, context, opportunities, profile, platform, and an RLS-oriented expiry test. No Playwright/Cypress/browser E2E suite was found.

## Current validation status

Dependencies were restored with `pnpm install --frozen-lockfile` and the baseline was independently reproduced in the refreshed checkout:

- `pnpm check`: **passed**.
- `pnpm test -- --run`: **passed** — 12 test files passed, 2 skipped; 57 tests passed, 11 skipped.
- `pnpm build`: **passed** — Vite client/Nitro server build completed. The build emitted non-fatal third-party annotation warnings from Zod and an architecture reminder for the builder OS.

These are repository checks only. They do not prove hosted Supabase RLS state, production secret configuration, scheduled workflow execution, browser E2E behavior, safeguarding readiness, privacy approval, or physical-device compatibility.

## Implementation priority

### P0 — safety blockers before any pilot or broad deployment

1. Safe lifecycle state machine and reactivation invalidation.
2. Material employer/source/listing-change invalidation and verification history.
3. Manual-source exclusion and abnormal-feed safety rejection.
4. Persistent sync-run history and diagnosable admin controls.
5. Named safeguarding owner, approved escalation process, privacy/retention review, export, and account closure.

### P1 — operational completion

1. Full admin opportunity detail/editor and source configuration UI.
2. Persistent user notification preferences and delivery enforcement.
3. RLS/authorization integration verification in an isolated Supabase environment.
4. Admin and student E2E journeys.

### P2 — pilot evidence and readiness

1. WCAG 2.2 AA assessment/remediation.
2. Mobile/device test matrix and evidence.
3. Adult/organisation review and supervised pilot approval pack.
4. Only after these gates: Phase 4 CV/AI/interview/UCAS/career-data and provider expansion.

## Assumptions

- The attached production-readiness brief and user requirements are the acceptance baseline.
- The audit checkout at commit `afd45c0` is the authoritative source for this Stage A review.
- “Read-only audit” permits local report generation and dependency installation for checks, but not application-code changes, Git mutation, deployment, or production data writes.
- The inherited baseline results are historical evidence only until reproduced in the current checkout.

## Method

Static repository inspection of schema, checked-in migrations/RLS, server routers and DB functions, connector registry/ingestion, frontend route/page implementations, workflows, docs, and test inventory. Findings were cross-checked against an independent read-only audit of the same checkout. No production database, hosted Supabase policy state, browser session, or physical device was used as evidence.

## Confidence

**High** for code-presence/absence findings and lifecycle/data-flow findings cited to repository files. **Medium** for deployed-environment conclusions because hosted configuration, secrets, scheduled-job execution, production RLS state, and device testing were not independently verified. **Low** for any claim that depends on organisational approval, safeguarding ownership, privacy/legal review, provider terms, or operational practice not represented in the repository.

## Failure modes and limitations

- A source file may exist but not be deployed or configured; repository evidence is not proof of production enablement.
- RLS SQL being checked in is not proof that hosted Supabase has applied every migration.
- Static UI controls do not prove server-side behavior or delivery semantics.
- No safeguarding readiness, privacy compliance, approval, physical-device testing, or production safety should be inferred from this audit.
- The successful local checks do not cover the unimplemented lifecycle, admin UI, privacy, safeguarding, accessibility, mobile, or E2E requirements identified above.

## Stage A decision

**Stage A complete.** The repository is suitable for a targeted P0 implementation pass, but not for a supervised youth pilot or wider production deployment. Further code changes should begin only against the prioritized matrix above, with human approval gates kept separate from technical implementation.
