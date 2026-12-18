# Empower18 delivery backlog

A route or button is complete only when its data, access controls, tests and governance are in place. Reconciled on 17 December 2026 against [main at 9c23b9e](https://github.com/Anas300113/Empower18/commit/9c23b9e39ef9eebcb79a6e7133b47dc726be808c) after PRs #2 through #14. See the [engineering plan](docs/ENGINEERING-PLAN.md) for delivery order and [pilot readiness](docs/PILOT-READINESS.md) for operational gates. Historical findings and reports are indexed in [`docs/archive/README.md`](docs/archive/README.md).

## P0 — pilot safety and usefulness

- [ ] Confirm a permitted opportunity source, current source terms, credentials and named source owner. Workopia remains disabled without written republication permission; GOV.UK remains inactive until its API access and source terms are approved. Do not populate the catalogue with sample listings.
- [ ] Review published opportunities for eligibility, location, deadlines, broken links, duplicates, provenance and freshness against the live catalogue.
- [ ] Configure and verify production Supabase, database, deployment and maintenance settings with the deployment owner. Compare production RLS policies with the tested schema before pilot use.
- [ ] Name a safeguarding lead and approve escalation, incident response, the teen-readable privacy notice, retention schedule and DPIA.
- [ ] Test authenticated onboarding, save/track and CV export in a dedicated non-production environment. Complete mobile, keyboard and assistive-technology review.
- [ ] Decide repository licensing intent. `package.json` currently declares MIT, while the repository has no `LICENSE` file. Do not add a legal license or change the package declaration until the owner confirms the choice.

## P1 — complete the student toolkit

- [ ] Persist display preferences server-side with account-scoped tests; they are browser-local today.
- [ ] Add tracker notes and dates, authenticated calendar export and season statistics using the existing ownership model.
- [ ] Add UCAS preparation, cover-letter drafting, practice drills and interview preparation only with approved scope, data contracts, safeguards and regression tests.
- [ ] Add action-based streaks only after the organisation approves the measurement definition and student-facing privacy language.
- [ ] Replace any remaining static career content with source-backed profiles, route comparisons and private pathway plans.
- [ ] Add verified learning resources and progress tracking, plus a support directory with official links, eligibility and review dates.
- [ ] Add persistent notification scheduling only after delivery, deduplication, consent, privacy and safeguarding review. Email and push remain disabled.

## P1 — operational readiness

- [ ] Submit an account deletion design for approval covering backup retention, legal holds, audit evidence and recovery. Keep implementation separate. Authenticated data export exists; deletion is not implemented.
- [ ] Add privacy-scrubbed error reporting, uptime alerts and zero-catalogue alerts after deployment ownership and recipients are approved.
- [ ] Add consent-based analytics only after purpose, retention, vendor, age-appropriate consent and safeguarding review are approved.
- [ ] Add crawler-visible public HTML and route-specific 404 behavior. Current SEO metadata is client-side and unknown SPA routes may return HTTP 200.
- [ ] Test the complete guest procedure allow-list and public response fields. Add a guest search limit across Express and Nitro.
- [ ] Provide a read-only RLS comparison script and checklist for the deployment owner.
- [ ] Confirm Vercel and Supabase production settings with the account owner. Repository evidence does not establish the live Vercel/Supabase configuration.
- [ ] Review and remove only packages proven unreachable from the live application; wrapper-only package candidates have been identified but not removed pending dependency-graph validation.
- [ ] Confirm branch-protection rules, required checks, review requirements and release ownership with the GitHub repository owner. No remote protection settings have been changed.

## P2 — governed operations and impact

- [ ] Add administrator content operations for careers, learning, support and events.
- [ ] Build approved group-event mentoring workflows with organisation approval and safeguarding review history. Direct private messaging remains out of scope.
- [ ] Add aggregate impact measurement with approved baseline/follow-up instruments and documented limitations.
- [ ] Run supervised pilot feedback and accessibility reviews with the responsible organisation.

## Completed in repository

- [x] Split the workspace into lazy route modules with shared navigation and controls under `client/src/pages/workspace/`.
- [x] Keep guest Explore, Guides and opportunity details free of private saved-list and notification requests.
- [x] Verify both Nitro asset outputs and run disposable PostgreSQL and browser journeys in CI.
- [x] Test authenticated application-data downloads and cross-account isolation using local identities.
- [x] Four-step authenticated onboarding, live catalogue pagination and URL-backed Explore filters.
- [x] Removed the unreachable seven-step onboarding and unsupported letter/UCAS placeholder screens; those URLs now show not-found UI.
- [x] Landing route tiles now use supported route/type filters; graduate roles use a real search plus employment-route filter.
- [x] One `AuthProvider` owns the session. Regression tests cover late auth events and logout.
- [x] Removed the orphaned Workopia snapshot from the current source tree. Historical public Git objects were not rewritten, and written permission remains unconfirmed.
- [x] Moved dated root-level reports to `docs/archive/` and refreshed README/backlog guidance.
