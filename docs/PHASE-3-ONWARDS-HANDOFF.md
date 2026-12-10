# Empower18 handoff: Phase 3 onwards

## Mission

Continue the Empower18 repository at `/home/ubuntu/Empower18`. The product is a Warwickshire opportunity discovery and post-18 preparation service for 16–18 year olds. The target experience is polished, trustworthy and comparable in clarity to simplytk.com, while using only verified data and truthful empty states.

The user has already approved the engineering plan and all phases. The phase checkpoint rule still applies: complete one phase, validate it, summarize it, and stop for approval before starting the next phase.

## Repository and git state

- Repository: `https://github.com/Anas300113/Empower18`
- Local path: `/home/ubuntu/Empower18`
- Branch: `main`
- Current pushed commit: `0112355` (`Merge remote-tracking branch 'origin/main'`)
- Phase 2 implementation commit: `8c4a15f refactor: consolidate student workspace routes`
- Phase 1 implementation commit: `3203027 feat: stabilize security and browser quality gates`
- Working tree was clean after the Phase 2 push.
- The user explicitly superseded the earlier no-direct-main instruction with: commit straight to `main`, do not create branches.
- Do not force-push. Integrate remote changes before pushing.
- Use the commit trailer when creating commits: `Co-authored-by: Manus <dev-agent@manus.ai>`.

## Product and engineering constraints

- Keep one student-facing product under `/app/*`.
- Do not put placeholder, fake or sample opportunity data on student-reachable screens.
- Use real server data or designed loading, error and empty states with a next action.
- Show source provenance, verification state and freshness wherever opportunity data is displayed.
- Do not claim external systems are verified unless the relevant credentials and environment were actually used.
- Every bug fix needs a regression test that fails before the fix and passes after it, or an explicit reason why a direct regression test is impossible.
- At the end of every phase, run at minimum:
  - `pnpm check`
  - `pnpm test`
  - `pnpm build`
- Also run relevant quality gates:
  - `pnpm lint`
  - `pnpm check:encoding`
  - `pnpm test:e2e`
  - `git diff --check`
- Stop after the phase checkpoint. Do not begin the next phase in the same turn unless the user approves it.

## Current application architecture

- Frontend: React 19, TypeScript, Vite, Wouter, TanStack Query/tRPC.
- Backend: Express/tRPC compatibility layer plus Nitro/Vercel route output.
- Auth: Supabase Auth.
- Database: PostgreSQL with Drizzle.
- Student workspace: `client/src/pages/Empower18.tsx`.
- Admin surface: `client/src/pages/Admin.tsx`.
- Route layer: `client/src/App.tsx`.
- Live opportunity procedures: `server/routers/opportunities.ts` and related database modules.
- Student applications/tracker procedures: `server/routers/applications.ts` and `server/db/applications.ts`.
- CV builder: `client/src/pages/CvBuilder.tsx`.
- Shared deadline helpers: `shared/deadlines.ts`.
- Shared safe redirects: `shared/redirects.ts`.
- Security middleware: `server/_core/security.ts` and `server/_core/index.ts`.
- Browser tests: `tests/e2e/public-journeys.spec.ts`.
- Engineering plan: `docs/ENGINEERING-PLAN.md`.

## What Phase 2 delivered

Phase 2 consolidated the product and repository:

- Legacy routes redirect to canonical routes:
  - `/dashboard` → `/app`
  - `/opportunities` → `/app/explore`
  - `/opportunities/:id` → `/app/opening/:id`
  - `/careers` → `/app/explore`
  - `/applications` → `/app/tracker`
  - `/tools` and `/tools/cv` → `/app/cv`
  - `/notifications` → `/app/alerts`
  - `/support` → `/app/guides`
  - `/settings` → `/app/profile`
- Canonical workspace routes remain reachable for logged-out browsing. Account actions still prompt for authentication.
- `/admin` remains protected by `AdminGate` and role membership.
- The old student `Platform.tsx` was removed. Admin code was extracted to `client/src/pages/Admin.tsx`.
- Confirmed-unreferenced starter files and server utilities were removed.
- Unused dependencies were removed: AWS SDK packages, `streamdown`, `@types/google.maps`, and `add`.
- Browser regression coverage includes canonical button navigation, legacy redirects and axe coverage.

Phase 2 validation passed:

- `pnpm check`: passed.
- `pnpm test`: 76 passed, 16 skipped because database/RLS tests need environment-dependent services.
- `pnpm build`: passed with existing dependency annotation and chunk-size warnings.
- `pnpm lint`: 0 errors; two existing React hook warnings.
- `pnpm check:encoding`: passed.
- `pnpm test:e2e`: 5 passed.
- `git diff --check`: passed.

## Phase 3: trustworthy live catalogue

### Goal

Make the opportunity catalogue trustworthy from ingestion to public presentation. Use approved sources only. Ensure users can understand where each listing came from, when it was checked, whether it is still current, and how to find the original application.

### Work items

1. **Source activation and permissions**
   - Inspect active source records and source connectors in the database schema and admin router.
   - Confirm source terms, permitted use, official URLs, retrieval method and ownership before activating a source.
   - Do not republish Workopia or any third-party source without explicit permission. The remote repository may receive automated Workopia listing sync commits; do not reintroduce a repository-writing ingestion workflow.
   - Keep source health states explicit: unknown, healthy, degraded or unhealthy.

2. **Public catalogue read model**
   - Add or verify a public procedure for the live published count and the closing-soonest opportunities.
   - Return only records that satisfy publication safeguards and are not expired.
   - Include source name, canonical source URL, source last checked, verification timestamp/evidence, organisation, location, eligibility and deadline.
   - Avoid selecting unnecessary columns.

3. **Homepage data**
   - Remove static proof claims such as hard-coded route counts or fake catalogue numbers.
   - Show live counts only when the read model returns a real count.
   - Show a designed empty state if no verified listings are available.
   - Include freshness wording and a clear browse action.

4. **Countdown and expiry**
   - Use `shared/deadlines.ts` everywhere deadline status is shown.
   - Handle timezone boundaries, missing deadlines, rolling expiry and expired records.
   - Do not display expired opportunities in public results.
   - Add tests for null, past, today, one-day, two-day and longer deadlines.

5. **Search, filtering and pagination**
   - Add typed pagination or infinite loading.
   - Synchronize search, route, category, type, district and sort state with the URL.
   - Preserve state through refresh and browser back/forward navigation.
   - Test page boundaries, no-result states and invalid query parameters.

6. **Listing details**
   - Keep the original organisation link prominent.
   - Make it clear that Empower18 does not submit applications.
   - Show source and last-checked metadata.
   - Ensure save and tracker actions handle logged-out and mutation-error states.

7. **Tests and data fixtures**
   - Add server tests for publication filtering, expiry and source metadata.
   - Add browser tests for URL filters, pagination, empty catalogue, source metadata and expired listings.
   - Use deterministic test fixtures. Do not add fixtures that appear on student screens outside test mode.

### Phase 3 acceptance gate

- No hard-coded sample opportunity content is reachable.
- Public count and listings come from approved server data.
- Expired/unverified records are excluded.
- Source metadata and official application links render correctly.
- Search/filter/pagination URL state survives refresh and navigation.
- `pnpm check`, `pnpm test`, `pnpm build`, lint, encoding, E2E and diff checks pass.
- Record which production source permissions and catalogue records were not externally verifiable.
- Update `docs/ENGINEERING-PLAN.md`, commit to `main`, push, then stop for approval.

## Phase 4: onboarding and accessible UX

### Goal

Make the first-run experience short, clear and usable on mobile and with assistive technology.

### Work items

- Reduce onboarding to four steps or fewer where possible.
- Persist answers once using a clear, typed contract.
- Land the student on live matches or a truthful no-match state.
- Add clear next-step progress based on real saved/tracker data.
- Implement server-backed display preferences if cross-device persistence is required. Keep browser-only preferences clearly labeled otherwise.
- Standardize loading, empty, error and retry states across home, Explore, detail, tracker, CV and guides.
- Test keyboard navigation, focus management, labels, headings, dialog behavior, contrast and 360px layouts.
- Fix the existing React hook warnings where safe:
  - `client/src/pages/CvBuilder.tsx` around line 489.
  - `client/src/pages/Empower18.tsx` around line 1061.
- Add SEO metadata for public routes.
- Add sitemap and robots behavior.
- Add structured data only for verified eligible opportunities. Do not emit JobPosting data for incomplete or unverified records.
- Add browser tests for metadata, mobile layout and accessibility.

### Phase 4 acceptance gate

- Onboarding uses real data contracts and has no sample output.
- Every reachable primary screen has loading, error and empty behavior.
- 360px and keyboard journeys pass.
- Axe checks pass without serious or critical violations.
- SEO files and structured data are generated only for valid public content.
- All mandatory commands pass.
- Update the plan, commit and push to `main`, then stop for approval.

## Phase 5: approved reasons to return

Only implement features backed by a data contract and safeguarding decision. Features involving AI, messaging, email, push notifications, public identity or adult contact remain disabled by default until formally approved.

### Candidate features

1. Deadline alerts and alert preferences.
2. Tracker upgrades with stage dates, notes, tasks, calendar export and season statistics.
3. Deterministic, rule-based CV feedback. Do not add AI feedback without safeguarding and DPIA approval.
4. UCAS coaching with persisted, user-owned records.
5. Cover-letter persistence and editing.
6. Three deterministic practice drills with server-side scoring.
7. Interview preparation with private, structured prompts.
8. Action-based streaks that do not shame students.
9. Safeguarded leagues only after approval. Avoid public real names by default.
10. Mentoring or chat only after safeguarding, moderation, reporting, retention and contact-boundary approval.

### Feature flag rules

- AI feedback: disabled by default and listed as awaiting approval.
- Direct mentor chat: disabled by default and listed as awaiting approval.
- Email/push to students: disabled by default and listed as awaiting approval.
- Public real-name leaderboards: disabled by default and listed as awaiting approval.
- Any adult-to-minor communication: disabled until a named safeguarding owner approves it.

### Phase 5 acceptance gate

- Each feature has a schema/procedure, ownership checks and regression tests.
- Student-owned records are isolated by authenticated user ID.
- Unsupported features show truthful empty states rather than simulated success.
- All sensitive features are disabled by default and documented as awaiting approval.
- Mandatory commands and relevant browser/accessibility tests pass.
- Update the plan, commit and push to `main`, then stop for approval.

## Phase 6: production readiness

### Goal

Prepare the product for a controlled pilot without claiming external readiness that has not been verified.

### Work items

- Add privacy-scrubbed error tracking.
- Add uptime monitoring for `/api/health` and key public routes.
- Add zero-catalogue and stale-source alerts.
- Implement and test authenticated data export.
- Implement and test authenticated account deletion, including owned opportunity saves, applications, CV data, preferences and audit behavior.
- Add privacy-preserving analytics only after consent and retention decisions.
- Configure branch protection and required checks if the repository owner approves the policy. The current task convention still uses direct commits to `main`.
- Add preview deployments and deployment smoke tests.
- Add a teen-readable privacy notice and consent language.
- Complete a DPIA checklist and document the safeguarding owner.
- Confirm Supabase, Vercel, production database/RLS, source permission and GitHub Actions behavior with real credentials before making production claims.
- Document supported deployment configuration in `docs/DEPLOYMENT.md`.

### Phase 6 acceptance gate

- Monitoring does not capture passwords, tokens, full CV content or unnecessary minor data.
- Export and deletion are tested for ownership and completeness.
- Health, deployment and maintenance endpoints have smoke tests.
- Privacy notice, consent, retention and DPIA checklist are present.
- Production blockers have named owners and status.
- Mandatory commands pass, relevant external checks are run where credentials exist, and unverified checks are explicitly listed.
- Update the plan and commit/push the final phase to `main`.

## Known external verification gaps

These were not verifiable from the local sandbox during Phase 2:

- Supabase sign-up, sign-in, reset and email verification using production credentials.
- Production Supabase configuration and redirect allowlists.
- Vercel deployment responses and production route behavior.
- Disposable PostgreSQL/RLS integration suite.
- Actual production opportunity catalogue contents.
- Source terms and republishing permissions.
- GitHub Actions results after the latest pushed commit.
- Uptime, error tracking and alert delivery.

Do not silently convert these gaps into claims of readiness. Run them when access is available and record the exact result.

## Required final report after each phase

Use this structure:

1. Phase name and commit hash.
2. What changed, grouped by product, backend, tests and docs.
3. Files added, modified and deleted.
4. Commands run with pass/fail results.
5. Warnings and skipped tests.
6. External checks that were not verifiable.
7. Safeguarding features still disabled or awaiting approval.
8. Stop and request approval before the next phase.
