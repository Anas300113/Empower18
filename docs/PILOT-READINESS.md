# Empower18 pilot readiness

**Assessment date:** 4 December 2026
**Repository commit:** `5016111` plus the current uncommitted implementation pass
**Decision:** not ready for an unsupervised youth pilot.

## Readiness status

| Capability                                    |                                  Implemented |                        Tested |     Operational in production | External gate                                                          |
| --------------------------------------------- | -------------------------------------------: | ----------------------------: | ----------------------------: | ---------------------------------------------------------------------- |
| Supabase authentication and role checks       |                                          Yes |                           Yes | Not verified in this checkout | Production environment and auth configuration                          |
| Opportunity publication safeguards            |                                          Yes |                           Yes |                  Not verified | Live database, source permission and catalogue QA                      |
| Opportunity discovery and application tracker |                                          Yes |                       Partial |                  Not verified | Browser/mobile journey testing                                         |
| Structured CV builder                         |                                          Yes |          Yes, router coverage |                  Not verified | Apply migration 0016, RLS database test, production migration approval |
| AI CV/application assistance                  |                                           No |                            No |                            No | Server provider, safety evaluation and usage limits                    |
| Career explorer and route comparison          |                 Partial, source-backed model | No source-backed journey test |                            No | Authoritative content model and review owner                           |
| Learning catalogue and tracker                |                Source-backed catalogue model |                            No |                            No | Providers, verification dates and content owner                        |
| Support directory                             |                Source-backed directory model |                            No |                            No | Verified organisations, referral routes and review dates               |
| Mentoring                                     |      Staff-mediated request and review model |                            No |                            No | Adult safeguarding lead and organisational approval                    |
| Notifications                                 | Persistent in-app preferences and read state |                            No |                            No | Provider opt-in, delivery worker and notification QA                   |
| Impact measurement                            |                                           No |                            No |                            No | Cohort design, baseline/follow-up approval and data minimisation       |
| Data export/deletion                          |                              Partial UI only |                            No |                            No | Implement and test policy-compliant workflows                          |
| Accessibility                                 |                Partial technical affordances |                 No full audit |                            No | WCAG 2.2 AA human/device assessment                                    |

## Minimum pilot gates

1. A named safeguarding lead and escalation route are approved by the responsible organisation.
2. A DPIA, privacy notice, retention schedule and deletion/export process are reviewed and signed off.
3. The new CV migration is applied to a disposable database, RLS tests run with two users, and the production migration is separately approved.
4. Opportunity sources have documented permitted use, official URLs, review cadence and an owner. No listing is presented as verified merely because it was fetched.
5. Student journeys are tested on current mobile browsers with keyboard navigation and screen readers where relevant.
6. The support directory contains verified referral routes and the safeguarding panel has an approved reporting process before it promises reporting.
7. Email, AI and analytics are either disabled or configured with explicit consent, minimisation, provider review and incident handling.
8. Pilot consent/participation arrangements and baseline/follow-up questions are approved by the participating organisation.
9. Rollback, backup, incident response and support ownership are rehearsed.

## What this pass delivered

The highest-value newly completed slice is the private CV builder. A student can create multiple CV versions, edit actual experiences and skills, reorder entries, choose a template, see a live preview, autosave, manually save, delete a document and use the browser print flow to save a PDF. The UI explicitly keeps suggestions optional and does not invent experience; an AI assistant itself is not present.

## Evidence and limitations

The repository previously passed `pnpm check`, `pnpm test` and `pnpm build`; the latest content-slice changes require a fresh validation run. The test suite contains 65 passing tests and 11 intentionally skipped RLS/database tests in this sandbox because no disposable `TEST_DATABASE_URL` was configured. No production migration, deployment, live sync, email or external notification was executed. The live verification evidence is recorded in [PRODUCTION-VERIFICATION-2026-12-04.md](./PRODUCTION-VERIFICATION-2026-12-04.md).
