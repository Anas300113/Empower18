# Empower18 final execution report

**Report date:** 5 December 2026
**Repository:** `https://github.com/Anas300113/Empower18`
**Branch:** `main`
**Implementation commit verified before this report:** `b083fcb7a9dcd786ba3ead7f48b593cbb179b45c`

## Executive summary

This execution pass moved Empower18 from a locally implemented, partially documented product state to a production-deployed technical foundation with governed student-toolkit functionality. The existing React/Express/tRPC/Drizzle/PostgreSQL/Supabase architecture was preserved. No second authentication system, second database, force-push, production-data overwrite or unrestricted mentor messaging workflow was introduced.

The largest real functionality gaps addressed were the private CV workflow, source-backed student resources, pathway plans, persistent notifications and staff-mediated mentoring requests. Each slice includes server-side procedures, validation and access control, database persistence, frontend states and automated authorization coverage. The changes were applied through checked-in Drizzle migrations and deployed through the existing GitHub/Vercel/Supabase path.

The deployment, migration and live-health evidence is now complete for the implementation commit. The product is not yet approved for an unsupervised youth pilot because external permission, safeguarding/privacy approval, accessibility evidence and catalogue-quality work remain human/operational gates.

## 1. Starting problem and prioritisation reasoning

The project had a broad mission and many visible interfaces, but visible buttons and static cards could not be treated as finished product capability. The implementation was therefore prioritised around the smallest vertical slices that could produce durable value and safety evidence:

1. **Protect private student work first.** A CV contains personal information and should not be represented by browser-only state. The CV slice was chosen because it is high-value, independently testable and safety-sensitive.
2. **Add governed content rather than unrestricted social features.** Career, learning and support content can be useful without exposing student profiles or enabling unmoderated adult contact. Content was modelled as curated resources with source and review metadata.
3. **Persist user intent and follow-up state.** Pathway plans, notification read state and preferences turn static discovery into a trackable product capability without introducing email or external notification risk.
4. **Keep mentoring staff-mediated.** Mentoring requests have explicit states and administrative review. There is no direct private messaging, public profile or unsupervised meeting workflow.
5. **Deploy only after checks and migrations were explicit.** The changes were type-checked, tested, built, migrated through the authorised Supabase workflow and deployed from the exact Git commit.

This sequencing deliberately leaves AI application assistance, impact measurement and external messaging behind explicit consent, provider, safeguarding and evaluation gates rather than presenting placeholders as completed functionality.

## 2. Implemented product and engineering changes

### Private CV builder

The CV builder is implemented as a structured private document workflow rather than a mock editor:

- Shared Zod model in `shared/cv.ts`.
- Student-owned `cv_documents` persistence.
- Student CRUD tRPC procedures in `server/routers/cv.ts`.
- Ownership checks in the data-access layer.
- RLS policy for database-level isolation.
- Autosave and manual save.
- Multiple CV versions.
- Reorderable experience, education, skill and other entries.
- Templates and live preview.
- Delete flow.
- Browser print-to-PDF flow.
- `/tools/cv` route and Tools-page entry point.
- Explicitly optional suggestions; the system does not invent qualifications or experience.

### Curated resources and pathways

The student toolkit now includes source-backed resource handling for career, learning and support content:

- `curated_resources` model and access layer.
- Source URL, attribution and review-oriented fields.
- Safe empty and static fallback states when live content is unavailable.
- Private `pathway_plans` persistence for a student’s selected next steps.
- Student-facing career explorer, learning content and support directory integration.
- Admin resource create/update procedures.

Content is not treated as verified merely because it was fetched. Source ownership, review dates, eligibility and referral quality remain operational responsibilities.

### Notifications

Notifications now have persistent state rather than only transient interface behaviour:

- Notification list/read state.
- Student notification preferences.
- Server procedures and data-access functions.
- No external email or push delivery was enabled as part of this pass.

### Staff-mediated mentoring

Mentoring was intentionally implemented as a controlled request workflow:

- `mentoring_requests` table.
- Student request creation and withdrawal.
- Staff/admin review.
- Pending, approved, declined and withdrawn states.
- Role-enforced procedures.
- No direct private messaging with unknown adults.
- No public student profiles.
- No exposure of private contact details.
- No unsupervised meeting arrangement.
- No mentor visibility before organisational approval.

## 3. Repository files and migrations

Primary implementation files include:

- `client/src/pages/CvBuilder.tsx`
- `client/src/pages/Platform.tsx`
- `client/src/App.tsx`
- `shared/cv.ts`
- `server/db/cv.ts`
- `server/db/resources.ts`
- `server/db/notifications.ts`
- `server/db/mentoring.ts`
- `server/routers/cv.ts`
- `server/routers/resources.ts`
- `server/routers.ts`
- `drizzle/schema.ts`
- `server/cv.test.ts`
- `server/resources.test.ts`

Checked-in migrations:

- `drizzle/migrations/0016_cv_documents.sql`
- `drizzle/migrations/0017_content_pathways_mentoring.sql`
- `drizzle/migrations/meta/_journal.json`, aligned through `0017`.

The production Supabase migration history verified the corresponding entries:

- `20261205140236` — `cv_documents`
- `20261205140245` — `content_pathways_mentoring`

Production tables verified with RLS enabled:

- `cv_documents`
- `curated_resources`
- `pathway_plans`
- `mentoring_requests`

The new production tables contained zero rows at verification time. Existing production opportunity data was not overwritten.

## 4. Tests, checks and build evidence

The recorded local verification completed successfully:

- `pnpm check` — passed.
- `pnpm test` — 14 test files passed; 68 tests passed.
- 11 database/RLS tests were skipped because no `TEST_DATABASE_URL` was configured.
- `pnpm build` — passed.
- `git diff --check` — passed.
- Migration filenames and migration journal — aligned through `0017`.
- Vercel client compilation and Nitro server bundle — completed successfully.

The skipped database tests are a known limitation. The user explicitly changed the earlier requirement and instructed that no disposable test database was needed. Consequently, no two-user disposable PostgreSQL RLS isolation run was claimed or fabricated.

No full mobile-browser, keyboard, screen-reader or assistive-technology audit was claimed. Those require actual device and human/device evidence.

## 5. Production actions and evidence

### Supabase

- Project: `nasefnbffsdxzjplzfmh`.
- Health: `ACTIVE_HEALTHY`.
- Region: `eu-west-1`.
- PostgreSQL: 17.11.
- Migrations `0016` and `0017` applied through the authorised Supabase migration workflow.
- Migration history re-read after deployment and contained both new migrations.
- New tables and RLS state verified.
- No production data overwrite performed.

### GitHub

- Remote: `origin/main`.
- Final implementation commit: `b083fcb7a9dcd786ba3ead7f48b593cbb179b45c`.
- Local `HEAD` matched `origin/main`.
- Working tree was clean.
- No force-push was used.
- Existing upstream commit `d01babc` was preserved and the implementation was rebased safely on top of it before the final push.

### Vercel

- Project: `empower18`.
- Project ID: `prj_LZKZkeORTNBnQsiWInSMOZh7IfJb`.
- Production deployment: `dpl_5SqxQPH4nsLSVEZQT8dx1Rg89tTW`.
- Target: `production`.
- State: `READY`.
- Deployment metadata commit SHA: `b083fcb7a9dcd786ba3ead7f48b593cbb179b45c`.
- Framework reported by Vercel: Nitro.
- Region: `iad1`.
- Aliases:
  - `https://empower18.vercel.app`
  - `https://empower18-anas300113s-projects.vercel.app`
  - `https://empower18-git-main-anas300113s-projects.vercel.app`
- Preview deployment from the same implementation commit also reached `READY`.

### Live health check

`GET https://empower18.vercel.app/api/health` returned:

```json
{"status":"ok"}
```

This confirms the deployed service is responding. It does not substitute for authenticated role-journey testing or accessibility review.

## 6. Opportunity catalogue and Workopia review

The live opportunity review found:

- 685 draft records.
- 244 pending-review records.
- 167 closed records.
- 5 published records.

The bounded duplicate checks found no duplicate canonical URLs or duplicate published titles in the reviewed queries. However, the reviewed published records had missing `canonical_url`, `external_application_url` and `next_review_at` values. They therefore require manual review before being treated as pilot-safe.

Remaining catalogue checks include:

- Official application and canonical URLs.
- Current age eligibility.
- Deadline or rolling-status confirmation.
- Warwickshire relevance or remote eligibility.
- Attribution and permitted-use evidence.
- Next review date.
- Takedown route.
- Broken-link verification.

The Workopia source is active and healthy, but formal written permission to reuse and republish the data remains unconfirmed. No clear repository licence file was found in the reviewed path. The source’s active status and the repository’s public availability are not treated as a bilateral licence or partnership agreement.

## 7. Safeguarding, privacy and under-18 controls

Implemented technical boundaries include:

- Student-owned private CV records.
- Role-enforced server procedures.
- RLS on new private tables.
- No public student profiles.
- No exposed private contact details.
- No unrestricted private messaging with unknown adults.
- Staff-mediated mentoring requests.
- No mentor visibility before approval.
- No unsupervised meeting workflow.
- No unnecessary identity-document workflow.
- Optional rather than fabricated CV suggestions.

Still requiring adult/organisational review:

- Named safeguarding lead and approval.
- Privacy lead approval.
- Pilot owner approval.
- DPIA.
- Final privacy notice.
- Retention and deletion schedule.
- Incident-response and escalation procedure.
- Approved group-event mentoring process.
- Consent and participation arrangements.
- Provider review and consent for any future AI, analytics, email or notification delivery.

## 8. Third-party reuse and licensing record

The Workopia repository and terms were reviewed for source provenance. The reviewed repository did not expose an obvious `LICENSE` file, and the terms did not provide sufficiently clear permission for this youth-service republishing use. A draft permission request was added at `docs/WORKOPIA-PERMISSION-REQUEST.md`.

Until written confirmation is received, the source should be treated as permission-pending. The product must retain source URLs, verification dates, attribution wording, licence/permission evidence and takedown contact information for any reused records.

No unverified partnership, licence, impact result or safeguarding approval is reported as fact.

## 9. Remaining product gaps

The following are not falsely represented as complete:

- AI CV/application assistance.
- Source-backed journey tests for career, learning and support content.
- External notification delivery.
- Impact measurement and cohort evaluation.
- Complete data export/deletion workflows.
- Full WCAG 2.2 AA human/device assessment.
- Approved group-event mentoring operations.
- Formal catalogue quality review and source permission.

## 10. Final readiness decision

**Technical deployment status:** complete for the implementation commit.
**Production migration status:** complete and verified.
**Live service status:** healthy.
**Supervised pilot status:** conditionally possible only after the external gates below.
**Unsupervised/public youth pilot:** not approved.

Minimum gates before a supervised pilot:

1. Workopia permission/licensing and attribution terms are documented, or the affected source records are removed.
2. Published opportunity URLs, deadlines, eligibility, location relevance and review dates are manually verified.
3. Safeguarding and privacy leads approve the operating model.
4. DPIA, privacy notice, retention/deletion and incident response are approved.
5. Mobile, keyboard and assistive-technology testing is performed and recorded.
6. Approved mentoring/event workflow and escalation route are documented.
7. Consent, support ownership, rollback and backup procedures are rehearsed.
8. The organisation explicitly records acceptance of the waived disposable RLS-test evidence or supplies an approved test database for a follow-up run.

## 11. Confidence and limitations

**Confidence:** High for repository parity, production deployment state, migration history and live health response. Moderate for end-to-end product readiness because content quality, accessibility, safeguarding and partner-permission evidence require human review.

**Limitations:** A health endpoint only proves service reachability. It does not prove authenticated student flows, two-user database isolation, real mobile layout quality, keyboard semantics, screen-reader output, catalogue correctness or safeguarding suitability. The production database was not overwritten, and no unverified external action was represented as completed.
