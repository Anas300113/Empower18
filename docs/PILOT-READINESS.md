# Empower18 pilot readiness

**An unsupervised youth pilot remains blocked.** This assessment covers [main at 9c23b9e](https://github.com/Anas300113/Empower18/commit/9c23b9e39ef9eebcb79a6e7133b47dc726be808c) on 17 December 2026, after PRs #2 through #14.

The table separates repository tests from operational sign-off. Production observations are historical. This review used repository and CI evidence only.

## Readiness status

| Capability | Implemented | Tested | Operational in production | Remaining gate |
|---|---:|---:|---:|---|
| Authentication and role checks | Single AuthProvider and protected procedures | Session, logout and admin gate tests | Provider journey unverified here | Supervised sign-in, recovery and logout |
| Opportunity publication safeguards | Publication checks and takedown suppression | Router and admin browser tests | Catalogue quality unverified | Permission, provenance and catalogue review |
| Discovery and tracker | Lazy workspace screens and guest browsing | Guest private-request checks, signed-in save and tracker journeys | Device coverage unverified | Mobile and accessibility review, guest API limits |
| Onboarding | Four authenticated steps and migration 0029 | Fixture-based onboarding and age-band coverage | Live onboarding unverified | Supervised account journey |
| Structured CV builder | Private documents and print export | Browser save and cross-student isolation tests | Live RLS unverified | Compare policies and exercise PDF export |
| AI CV/application assistance | No | No | No | Provider, safety evaluation, limits and consent |
| Career explorer and route comparison | Partial, source-backed | Partial | Deployed with safe fallbacks | Content owner and source review |
| Learning catalogue and tracker | Source-backed model | Partial | Deployed with safe fallbacks | Provider verification and content owner |
| Support directory | Source-backed model | Partial | Deployed with safe fallbacks | Verified referral routes and review dates |
| Mentoring | Staff-mediated request/review model | Authorization coverage | Deployed | Safeguarding lead and approved group-event process |
| Notifications | Persistent in-app state and preferences | Authorization coverage | Deployed; no external delivery | Delivery provider, consent and QA |
| Impact measurement | No | No | No | Cohort design and data-minimisation approval |
| Data export and deletion | Authenticated application export only | Two-account browser downloads and database isolation tests | Privacy-request process unverified | Review deletion design, retention and backup handling |
| Accessibility | Partial technical affordances | No full audit | Not verified | WCAG 2.2 AA human/device assessment |

## Minimum pilot gates

1. A named safeguarding lead and escalation route are approved by the responsible organisation.
2. A DPIA, privacy notice, retention schedule and deletion/export process are reviewed and signed off.
3. Confirm rights and attribution for each source before use. Keep Workopia disabled pending written permission. Removing its snapshot from the current tree leaves Git history intact and does not resolve any affected catalogue records.
4. Published opportunity records have verified official URLs, eligibility, deadlines, location relevance and review dates.
5. Student journeys are tested on current mobile browsers with keyboard navigation and screen readers where relevant.
6. The support directory contains verified referral routes and the safeguarding panel approves any reporting language.
7. Email, AI and analytics are either disabled or configured with explicit consent, minimisation, provider review and incident handling.
8. Pilot consent/participation arrangements and baseline/follow-up questions are approved by the participating organisation.
9. Rollback, backup, incident response and support ownership are rehearsed.
10. The deployment owner must review Supabase Security Advisor and compare production RLS flags and `pg_policies` with the disposable CI schema. Record and resolve differences before pilot approval.

## Implemented capabilities

The private CV builder is now a real vertical slice. A student can create multiple CV versions, edit experiences and skills, reorder entries, choose a template, see a live preview, autosave, manually save, delete a document and use the browser print flow to save a PDF. The server validates and persists the document, checks ownership and declares an owner-only RLS policy in the schema migrations. The UI keeps suggestions optional and does not invent experience; an AI assistant itself is not present.

The same implementation pass added source-backed career, learning and support resources, private pathway plans, persistent notification read state/preferences and staff-mediated mentoring requests with pending, approved, declined and withdrawn states. Direct private messaging and unsupervised mentoring were intentionally not implemented.

## Evidence and limitations

[Main CI](https://github.com/Anas300113/Empower18/actions/runs/50113129740) passed after #14. The workflow runs `pnpm verify` against disposable PostgreSQL. The integration suite in [workspace.spec.ts](../tests/integration/workspace.spec.ts) uses simulated identities. It covers public browsing, student journeys, account isolation, logout and admin actions. A downloaded application export excludes authentication-provider records and binary files.

The suite cannot establish hosted policy parity, real identity-provider behavior or a full assistive-technology review. Keep these gates open until the responsible owners record evidence.

Earlier evidence includes [CV and pathway isolation](https://github.com/Anas300113/Empower18/actions/runs/48966457123), [export completeness](https://github.com/Anas300113/Empower18/actions/runs/48968315509), [production verification](./PRODUCTION-VERIFICATION-2026-12-04.md) and the [December execution report](./FINAL-EXECUTION-REPORT-2026-12-05.md).
