# Empower18 pilot readiness

**Assessment date:** 12 December 2026
**Repository baseline reviewed:** `eaeac1a0f4130d58aa749b7fb86ea703f4d43975`
**Decision:** not ready for an unsupervised youth pilot.

## Readiness status

| Capability | Implemented | Tested | Operational in production | Remaining gate |
|---|---:|---:|---:|---|
| Supabase authentication and role checks | Yes | Existing coverage | Production service deployed | Authenticated production journey review |
| Opportunity publication safeguards | Yes | Existing coverage | Existing data operational; new catalogue review incomplete | Source permission and catalogue QA |
| Opportunity discovery and application tracker | Yes | Partial | Deployed | Browser/mobile journey testing |
| Structured CV builder | Yes | Component/router coverage; CV and pathway cross-student isolation in `student-toolkit.test.ts`, CI run [#62](https://github.com/Anas300113/Empower18/actions/runs/48966457123) | Migration applied and deployed; live RLS policy state not independently checked here | Compare production Supabase policies with CI schema and run supervised journey |
| AI CV/application assistance | No | No | No | Provider, safety evaluation, limits and consent |
| Career explorer and route comparison | Partial, source-backed | Partial | Deployed with safe fallbacks | Content owner and source review |
| Learning catalogue and tracker | Source-backed model | Partial | Deployed with safe fallbacks | Provider verification and content owner |
| Support directory | Source-backed model | Partial | Deployed with safe fallbacks | Verified referral routes and review dates |
| Mentoring | Staff-mediated request/review model | Authorization coverage | Deployed | Safeguarding lead and approved group-event process |
| Notifications | Persistent in-app state and preferences | Authorization coverage | Deployed; no external delivery | Delivery provider, consent and QA |
| Impact measurement | No | No | No | Cohort design and data-minimisation approval |
| Data export/deletion | Authenticated app-data export implemented; deletion not implemented | Disposable-Postgres export completeness and A/B exclusion tests pass in CI #63; no authenticated browser download test | Export route exists; deletion and production privacy-request operation are not complete | Verify signed-in browser journey, production policy alignment, deletion workflow and retention/backup policy |
| Accessibility | Partial technical affordances | No full audit | Not verified | WCAG 2.2 AA human/device assessment |

## Minimum pilot gates

1. A named safeguarding lead and escalation route are approved by the responsible organisation.
2. A DPIA, privacy notice, retention schedule and deletion/export process are reviewed and signed off.
3. Source permission and attribution terms are documented for Workopia, or affected records are removed.
4. Published opportunity records have verified official URLs, eligibility, deadlines, location relevance and review dates.
5. Student journeys are tested on current mobile browsers with keyboard navigation and screen readers where relevant.
6. The support directory contains verified referral routes and the safeguarding panel approves any reporting language.
7. Email, AI and analytics are either disabled or configured with explicit consent, minimisation, provider review and incident handling.
8. Pilot consent/participation arrangements and baseline/follow-up questions are approved by the participating organisation.
9. Rollback, backup, incident response and support ownership are rehearsed.
10. Review CI run [#62](https://github.com/Anas300113/Empower18/actions/runs/48966457123): it passed the two-user RLS suite against disposable plain PostgreSQL with the test auth schema. This is not production proof; inspect Supabase Security Advisor and compare production `pg_policies` with the CI database before pilot approval.

## What this pass delivered

The private CV builder is now a real vertical slice. A student can create multiple CV versions, edit experiences and skills, reorder entries, choose a template, see a live preview, autosave, manually save, delete a document and use the browser print flow to save a PDF. The server validates and persists the document, checks ownership and relies on a production RLS policy. The UI keeps suggestions optional and does not invent experience; an AI assistant itself is not present.

The same implementation pass added source-backed career, learning and support resources, private pathway plans, persistent notification read state/preferences and staff-mediated mentoring requests with pending, approved, declined and withdrawn states. Direct private messaging and unsupervised mentoring were intentionally not implemented.

## Evidence and limitations

Local verification passed `pnpm check`, `pnpm test` and `pnpm build`; local database tests are skipped when `TEST_DATABASE_URL` is absent. CI run [#62](https://github.com/Anas300113/Empower18/actions/runs/48966457123), on the Phase 6 commit, completed the disposable PostgreSQL bootstrap, migrations, test-role grants and full suite: 124 passed, 0 skipped, including the two-user profile/application/task/RLS suite and CV/pathway isolation. CI run [#63](https://github.com/Anas300113/Empower18/actions/runs/48968315509) passed 126 tests, including export completeness across Student A's records, exclusion of Student B's fixture IDs, omission of resume storage paths, and the guard that accounts for every public `user_id` table; all 12 Playwright tests also passed. CI uses plain PostgreSQL and a stand-in auth schema; it does not establish current production Supabase RLS settings. The export test does not include sign-in-provider records or binary files, and it is not an authenticated browser download journey. Run Supabase Security Advisor and compare production `pg_policies` before relying on this evidence for a pilot. No full mobile, keyboard, screen-reader or assistive-technology audit has been claimed.

See [production verification](./PRODUCTION-VERIFICATION-2026-12-04.md) and the [final execution report](./FINAL-EXECUTION-REPORT-2026-12-05.md) for the complete evidence record.
