# Empower18 current-state baseline audit

**Repository:** `https://github.com/Anas300113/Empower18`
**Branch:** `main`
**Commit audited:** `5016111` (`feat: redesign student dashboard command centre`)
**Audit date:** 4 December 2026
**Scope:** repository code, checked-in migrations, tests, workflows, configuration references and student/admin routes.

## Honest baseline

Empower18 is no longer only a frontend prototype. It has a Supabase Auth, PostgreSQL, Drizzle, Express and tRPC foundation; protected student and administrator procedures; RLS migrations; opportunity source ingestion; a publication and verification workflow; an application tracker; and a passing automated test/build baseline.

It is not yet a governed youth pilot. Several visible areas still use static content or local React state, and the repository does not prove that production credentials, migrations, source permissions, safeguarding ownership or deployment health are configured. A green build is therefore not evidence that the service is ready for unsupervised use by under-18s.

## Feature status

| Area                                           | Status                                                               | Evidence and limitation                                                                                                                                                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication and session handling            | Implemented and tested                                               | Supabase Auth context, server-side session checks and logout tests exist. Production provider configuration is external to this checkout.                                                                           |
| Student role and admin role checks             | Implemented and tested                                               | `studentProcedure` and `adminProcedure` enforce server-side role checks. RLS role policies are checked in.                                                                                                          |
| Onboarding persistence                         | Implemented and tested                                               | `profile.onboarding` writes to `student_profiles`; the visible onboarding completion screen still contains prototype wording.                                                                                       |
| Opportunity catalogue                          | Implemented but requiring operational integration                    | Published listings are database-backed, filtered, source-aware and expiry-aware. A live database and verified source feed are required to demonstrate useful inventory.                                             |
| Opportunity ingestion                          | Implemented but requiring operational integration                    | Greenhouse, Ashby, Lever and Workopia connectors are registered. Workopia is protected by validation and feed-safety checks. GOV.UK is retained as a disabled/manual source until its current contract is verified. |
| Opportunity verification and admin publication | Implemented and tested                                               | Admin routes support source records, review transitions, evidence, history, publication blockers and audit logging.                                                                                                 |
| Saved opportunities                            | Implemented                                                          | Student-owned table, tRPC procedures and RLS policy exist.                                                                                                                                                          |
| Application tracker                            | Implemented but requiring further journey tests                      | Student-owned applications, stages, events, notes and tasks are persisted. Browser-level coverage is still missing.                                                                                                 |
| CV builder                                     | Implemented in this pass; migration and production operation pending | Structured student-owned CV documents, autosave, manual save, delete, reorderable entries, three templates, live preview and print-to-PDF are now wired. Apply migration `0016_cv_documents.sql` before use.        |
| AI CV/application assistance                   | Not implemented                                                      | The interface explains responsible AI, but no student-facing assistant is wired. No claims should imply that it is available.                                                                                       |
| Career explorer                                | Frontend-only prototype/static sample data                           | Career cards and a pathway panel are local data. There is no source-backed career profile store, route comparison model or saved pathway plan.                                                                      |
| Learning catalogue and tracker                 | Missing/static support copy                                          | No learning-resource table, verification workflow or progress tracker is registered in tRPC.                                                                                                                        |
| Support directory                              | Static sample data                                                   | The page is useful as a signposting shell but organisations, contact routes and verification dates are not database-backed.                                                                                         |
| Mentoring                                      | Requires adult or organisational approval; not implemented           | No private adult messaging or mentor visibility is present. This is safer than exposing an ungoverned network, but the governed group-event foundation is still missing.                                            |
| Notifications                                  | Frontend-only prototype                                              | Notification tables exist in the schema, but the visible page still reads local `client/src/data.ts` and preference switches are not persisted.                                                                     |
| Settings, export and deletion                  | Partially implemented                                                | Settings contains links and local accessibility toggles. Profile editing, data export and account deletion are not wired end to end.                                                                                |
| Admin content operations                       | Partially implemented                                                | Opportunity, source, organisation and audit operations exist. Career, learning, support, safeguarding and impact consoles are not complete.                                                                         |
| Impact measurement                             | Missing                                                              | No cohort, baseline/follow-up or aggregate outcome model is implemented.                                                                                                                                            |
| Accessibility                                  | Partially implemented                                                | Skip link, focus states, reduced-motion CSS and semantic labels exist. WCAG 2.2 AA still requires human and device testing.                                                                                         |
| Privacy and safeguarding governance            | Technical foundation only                                            | RLS, privacy copy and safe mentoring constraints are present in code/docs, but DPIA, retention, safeguarding ownership and pilot approval remain external gates.                                                    |

## Routes inspected

Public routes include the landing page, authentication and support signposting. Authenticated student routes include onboarding, dashboard, opportunities, opportunity details, careers, applications, tools, notifications, settings and the new `/tools/cv` route. `/admin` is protected by a client gate and server-side `adminProcedure` routes. The client gate is not treated as authorization.

## Server and database observations

The server exposes `profile`, `opportunities`, `applications`, `cv` and `admin` tRPC routers in addition to auth/system routes. Student data-access functions constrain reads and writes by the authenticated Supabase user ID. The CV slice adds `cv_documents`, a checked-in migration and an explicit `auth.uid() = user_id` RLS policy.

The opportunity schema is materially ahead of the historical audit: sources, sync runs, verification history, organisations, canonical URLs, publication state, review dates, age fields and safety thresholds are represented. The repository still needs a production evidence review that confirms the source terms, scheduled job configuration and actual record quality.

## Technical risks

1. The checked-in migration history contains a historical schema snapshot gap. The new CV migration is intentionally minimal and additive; it must be applied in a disposable database before any production migration.
2. RLS database tests are skipped when `TEST_DATABASE_URL` is absent. The application-level tests do not replace disposable-database RLS tests.
3. There is no checked-in end-to-end browser suite covering registration, onboarding, CV persistence, mobile layout, opportunity saving or admin review.
4. Local content can look authoritative while remaining static or unverified. The UI must not present sample careers, support organisations or notification items as live verified records.
5. Email, AI, production database credentials, source permissions and named safeguarding ownership are external blockers, not implementation details that can be inferred from the repository.

## Recommended order from this baseline

**P0:** apply and test the CV migration in a disposable database; confirm production environment values; verify the Workopia source permission and actual catalogue counts; complete a safeguarding/privacy review; and add browser coverage for the opportunity and CV journeys.

**P1:** replace static careers with source-backed records, add the learning catalogue and support directory, and persist notification preferences before enabling email delivery.

**P2:** implement guided application/interview/UCAS tools, impact measurement, approved group-event mentoring and full data export/deletion workflows.

## Verification performed

- `pnpm check` — passed.
- `pnpm test` — passed: 13 test files, 65 tests passed; 2 RLS-related files containing 11 tests were skipped because no disposable database was configured.
- `pnpm build` — passed. The build emitted existing third-party Zod annotation warnings only.
- `git diff --check` — passed after the implementation changes.
- No production database, deployment, scheduled job, live source sync or external notification was invoked.

This document supersedes the historical `docs/backend/00-current-state-audit.md`, which remains useful only as a record of the earlier pre-Supabase state.
