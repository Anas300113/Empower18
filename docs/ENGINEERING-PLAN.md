# Empower18 engineering plan

**Repository:** `Anas300113/Empower18`
**Reviewed baseline** [9c23b9e](https://github.com/Anas300113/Empower18/commit/9c23b9e39ef9eebcb79a6e7133b47dc726be808c) on 17 December 2026
**Product boundary:** Warwickshire opportunity discovery and post-18 preparation for 16–18 year olds.

## Current engineering plan

PRs #2 through #14 are merged. Use the [backlog](../TODO.md) and [pilot gates](PILOT-READINESS.md) for current decisions.

| Merged work | Evidence on main |
|---|---|
| #2 through #6 | UK-wide location support, source onboarding and permission templates, catalogue empty states and protected runtime diagnostics. Source activation still requires permission. |
| #7 through #10 | Portable verification, public asset checks, workspace cleanup, lazy routes and logout protection. See `scripts/verify.ts`, `client/src/pages/Empower18.tsx` and the single `AuthProvider` in `client/src/main.tsx`. |
| #11 through #13 | Student write safeguards, architecture checks and migration 0029 for the full onboarding age answer. Migration 0028 covers listing takedown suppression. |
| #14 | Guest browsing avoids private reads on Explore, Guides and opening details. See `tests/integration/workspace.spec.ts`. |

The four-step onboarding flow replaces the removed seven-step flow. The Workopia snapshot is absent from the current tree. Its history and permission status remain separate issues.

### Next PRs in order

1. Pin the guest procedure list and public fields. Limit guest catalogue searches across both server adapters.
2. Supply an operator-run, read-only comparison of RLS status and policies against disposable PostgreSQL.
3. Prove dependency reachability before removing wrappers or packages. Nitro handlers import `h3` directly.
4. Pre-render landing, Explore and Guides with route metadata and return real HTTP 404s for missing pages and unavailable listings.
5. Persist calm mode and large text with owner-only RLS and a one-time import of browser preferences.
6. Submit an account deletion design for review. Implementation requires separate approval.

## Historical record from 9 December 2026

The original plan at `f00ff89` and subsequent checkpoints below preserve the evidence available at each date. Earlier findings about missing tests, the workspace split and duplicate listeners have been superseded. Historical direct pushes do not set the current review process.

### Original planning decision

The original plan proposed small branches and pull requests. The repository owner later explicitly authorized focused direct commits to `main`, without force-pushes and after integrating remote changes. That instruction supersedes the original workflow proposal. Hosted branch-protection settings remain unverified.

The product will use the `/app/*` experience as its only student-facing application. Existing backend capabilities will be reused where they are real. Where a capability has no governed data source or persistence contract, the UI will show a truthful empty state and a next action rather than sample content. Safeguarding-sensitive features remain disabled until the required organisational approval exists.

## Original research scope

The review covered the repository tree, client routes and pages, shared types, Express/tRPC entry points, all registered routers, database access modules, Drizzle schema and migrations, tests, GitHub Actions workflows, package and environment configuration, deployment files, README and current architecture/audit/safeguarding documents. The repository currently contains 198 tracked or generated files in the application, test, migration and documentation areas when generated build output is included.

The previous remediation is present in `f00ff89`: the main student home reads profile/opportunity/saved data, `/app/cv` uses the structured builder, rejected and withdrawn tracker stages are separate, request limits and security headers exist, resource links require HTTPS, logout clears `e18-*` keys, and the old `/start` path redirects into registration. The latest CI and Opportunity Sync workflow runs passed after that commit.

The following items are verified from source. Production sign-up, sign-in, password reset, Supabase configuration, Vercel routing, production database contents, RLS against a disposable database and live source permissions cannot be verified from this checkout without the relevant external configuration.

## Historical findings and proposed fixes

### P0: security and broken behaviour

| Finding | Evidence | Fix plan and acceptance test |
|---|---|---|
| Supabase direct browser calls are absent from the production CSP allowlist. | `server/_core/index.ts` sets `connectSrc` to `self` plus development websockets. `client/src/_core/auth.ts` uses the browser Supabase client. | Derive the configured Supabase origin from the server environment, add its HTTPS and `wss://` origins to `connect-src`, and keep a safe local-development fallback. Add a CSP/header test that asserts both origins. Run an authenticated browser smoke test against a configured deployment for sign-up, sign-in and password reset; record external configuration if unavailable. |
| The in-memory API rate limiter is not proxy-aware and retains expired keys forever. | `server/_core/index.ts` uses `req.ip` without `app.set("trust proxy", 1)` and stores entries in `requestWindows` without cleanup. | Set the correct trusted-proxy policy for the Vercel deployment. Replace the unbounded map with a bounded implementation that periodically deletes expired entries, or use a maintained limiter with shared storage when deployment topology requires it. Test forwarded IP handling, reset after the window, 429 behaviour and bounded map cleanup. |
| Rate limiting is process-local and therefore not reliable across multiple instances. | `server/_core/index.ts` keeps state in one process. | Document the single-instance assumption if it is guaranteed, otherwise move the limiter to shared storage and test two logical instances. Keep stricter limits for auth-adjacent and write procedures. |
| Workopia permission remains unconfirmed; an old snapshot had been committed to the public repository. | The old snapshot-writing workflow is absent from the current `.github/workflows`; `0022_block_unauthorised_workopia_republishing.sql` blocks automatic publication. The tracked JSON snapshot has been removed from the current tree, but earlier commits remain unchanged. | Keep Workopia disabled until written rights and scope are confirmed. Do not rewrite Git history or treat the database `permitted_use` text as permission evidence. |
| The current Opportunity Sync workflow treats an empty active-source result as success, which hides a zero-catalogue operational failure. | `.github/workflows/opportunity-sync.yml` now exits successfully on `syncResults: []` to stop repeated red runs. The production endpoint returned that payload. | Keep the workflow green only while explicitly emitting a warning, but add an operational health check or separate alert for zero active sources/listings. The product must show a clear empty catalogue state. Add a test distinguishing a valid no-source configuration from an invalid payload and a monitoring requirement for zero published opportunities. |
| The sign-in redirect loses the requested destination. | `client/src/App.tsx` redirects protected routes to `/login`; `/login` redirects to `/signin`; `SignInMock` always navigates to `/app`. | Preserve `next` across both redirects, accept only same-origin absolute paths beginning with `/`, reject protocol-relative and external URLs, and navigate to the validated destination after auth. Add tests for `/app/tracker`, encoded paths, external URLs and missing `next`. |
| The urgent badge is based on rendered text instead of the actual deadline. | `client/src/pages/Empower18.tsx` checks `opening.closing.startsWith("Closes in 2 days")`, while `closing` is currently a formatted date. | Add a typed deadline helper that returns days remaining from the source date, handles timezone and expired/null dates, and drives both countdown text and urgent styling. Test today, one day, two days, expired and missing deadlines. |
| Reachable code still contains stale sample content and unreachable demo flows. | `client/src/pages/Empower18.tsx` still contains `openings`, old onboarding, `CVScreen`, `ErrorOfflineState`, `ToastHost`, and sample wording. The current route redirect makes parts unreachable, but they remain compiled source and can be reintroduced accidentally. | Remove the dead flows and sample dataset after the replacement screens have focused tests. Ensure every reachable student screen uses server data or a designed empty/loading/error state. Add a route-level scan/test that rejects known fake student names and sample labels in rendered student screens. |
| Browser journey coverage is missing. | No Playwright suite exists for sign-up, onboarding, matching, save, tracker stage changes, CV save/reload/export or admin publishing. | Add Playwright tests with deterministic test fixtures and a disposable environment. Cover logged-out Explore and Guides, auth redirect preservation, onboarding persistence, save-to-tracker, Rejected, CV persistence/export, and admin draft/publish/pause. Do not claim external Supabase or Vercel flows pass without configured credentials. |
| Accessibility regression coverage is missing. | No axe integration or CI accessibility step exists. | Add Playwright + axe checks for public landing, Explore, Guides, sign-in, onboarding, home, tracker and CV. Add keyboard/focus checks and test at a 360px viewport. |
| Encoding corruption must be ruled out across the repository. | The brief names misdecoded UTF-8 em dashes, apostrophes and middle dots. The source search shows many Unicode punctuation characters but no automated encoding check exists. | Add a UTF-8 validation script and a scan for common mojibake sequences in user-facing source/docs. Normalize affected files to UTF-8 and add the check to CI. |

### P1: one product, not two

| Finding | Evidence | Fix plan and acceptance test |
|---|---|---|
| Two application interfaces and duplicate route families remain. | `client/src/App.tsx` routes `/app/*` to `Empower18`, while `/dashboard`, `/opportunities`, `/careers`, `/applications`, `/tools`, `/notifications`, `/settings` and `/support` use `Platform.tsx` or separate pages. | Move useful real capabilities into `/app/*`, redirect old student routes to canonical `/app/*` paths, and remove old student page imports after migration. Keep `/admin` as a protected canonical admin route and render it through the selected shell. Add a route matrix test proving every legacy route redirects or works. |
| `Empower18.tsx` is a large mixed route/data file. | `client/src/pages/Empower18.tsx` contains landing, auth, onboarding, workspace shell, Explore, detail, tracker, CV, guides, mentoring, alerts, profile and admin placeholder screens. | Split into typed modules under `client/src/features/` with shared API/view-model types. Remove `any` from the migrated screens and add focused component tests. Keep the route contract in `App.tsx` small and explicit. |
| The old onboarding, hard-coded openings and obsolete CV/error screens remain in source. | `client/src/pages/Empower18.tsx` contains `openings`, the seven-step `Onboarding`, `CVScreen` and `ErrorOfflineState`. | Delete these after route tests prove the canonical flows use `client/src/pages/Onboarding.tsx`, `CvBuilder.tsx` and live tRPC data. Replace all sample empty states with real empty states. |
| A second custom toast host remains alongside Sonner. | `Empower18.tsx` defines `ToastHost`, `toastMessage` and mounts `ToastHost`; Sonner is also mounted in `App.tsx`. | Remove the custom event/toast system and use Sonner for mutation success/error notifications. Test that save, unsave, stage update and profile save surface feedback. |
| Authentication creates one Supabase listener per `useAuth()` call. | `client/src/_core/hooks/useAuth.ts` subscribes in every hook instance; `App.tsx`, `Platform.tsx`, `Onboarding.tsx`, `CvBuilder.tsx` and other screens call the hook. | Create one `AuthProvider` that owns session restoration and the single `onAuthStateChange` subscription. Expose a typed context hook and migrate consumers. Test listener setup/cleanup and logout cache invalidation. |
| Starter-template files remain. | `client/src/components/AIChatBox.tsx`, `ManusDialog.tsx`, `Map.tsx`, `client/src/pages/ComponentShowcase.tsx`, `server/_core/imageGeneration.ts`, `voiceTranscription.ts`, `storageProxy.ts`, `dataApi.ts`, `map.ts`, `.manus-starter-init.json` and `template.json` are present. | Prove each file is unreferenced with import analysis, delete only unused files, and update the docs. Preserve any server utility that is actually used by a live route. Add a no-orphan-import check. |
| Unused UI wrapper and helper dependencies inflate the application install. | Reachability analysis found `cmdk`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `recharts`, `vaul`, `@hookform/resolvers`, `react-hook-form`, `date-fns` and `tailwindcss-animate` have no live application use (form hooks are only in an unreferenced wrapper). | Removed those packages and regenerated `pnpm-lock.yaml`. Kept `h3` for the Nitro API route and upgraded `superjson` because client and server tRPC both use it. Vitest was upgraded to v5; run the complete suite and build before merge. |
| Client types still use broad `any` casts. | `Platform.tsx`, `Empower18.tsx`, `server/db/opportunities.ts`, `server/routers/admin.ts`, UI composition helpers and tRPC session code contain `any`. | Replace reachable product-layer `any` with shared API/schema types first. Leave unavoidable third-party boundary casts documented and tested. Enforce a scoped no-`any` lint rule for `client/src/features` and new code. |
| Old student pages contain static or unsupported features. | `Platform.tsx` includes local careers/support/notification data and “not available yet” sections. | Move only backed capabilities into the canonical app. For unsupported UCAS, cover-letter, AI, mentoring chat and email features, show truthful empty states or feature-flagged disabled states with safeguarding status. |

### P1: repository hygiene and deployment

| Finding | Evidence | Fix plan and acceptance test |
|---|---|---|
| Temporary scripts, reports and Python cache are tracked. | Root contains `tmp-*.cjs`, `tmp-*.sh`, `tmp-*.txt`, `split1.js`, `test-baseline.txt`, and `research/dspy/__pycache__`. | Delete generated temporary files and cache; add `__pycache__/` and appropriate build/temp paths to `.gitignore`. Verify no tracked generated files remain. |
| Dated reports had been scattered in the repository root. | The five root reports named in the original finding have been moved to `docs/archive/`; their contents are preserved and indexed in `docs/archive/README.md`. | Use the current engineering plan, pilot readiness, deployment guide and backlog for present status; the archived reports remain historical evidence. |
| Audit and migration documentation is stale. | `docs/EMPOWER18-BASELINE-AUDIT.md` predates the latest interface changes; `drizzle/migrations/README.md` must be checked against migrations `0000`–`0023`. | Rewrite the current audit from verified source, update migration inventory and known snapshot caveats, and record the current test/build evidence. |
| Licensing/repository privacy is unclear. | `package.json` has `license: MIT` but no `LICENSE` file and no `private` field. | Either add the intended MIT license file after confirming ownership, or set `private: true` if this is not intended for redistribution. Add a CI check for the chosen policy. |
| Deployment configuration is inconsistent or underdocumented. | `vercel.json` is empty; `Dockerfile` and `app.config.ts` require review; the app has Express/tRPC and Vercel route adapters. | Choose and document the supported deployment target in `docs/DEPLOYMENT.md`. Make `vercel.json`, route handlers, production build and start scripts agree. Add a deployment smoke test for `/`, `/api/health`, `/api/trpc` and maintenance endpoints. |
| README lacks current CI status and quick-start guidance. | `README.md` has commands but no CI badge or five-minute local setup. | Add the GitHub Actions badge, required env setup, disposable database instructions, expected test caveats and a five-minute run-local section. |
| Workflows lack complete quality gates. | `.github/workflows/ci.yml` runs typecheck, tests and build but no ESLint, axe, Playwright or encoding checks. | Add staged quality jobs with explicit external-dependency handling. Keep the base CI deterministic and make database/RLS jobs fail clearly when setup is broken. |

### P2: trustworthy data and product quality

| Finding | Evidence | Fix plan and acceptance test |
|---|---|---|
| The catalogue can be empty and the current home proof row is not live. | `Empower18.tsx` home was changed to live data, but the public landing still says `5`, `Clear`, `Free` and describes example pathways. | Add a public read model for live count and closing-soonest five. Remove example labels and static proof claims. Show last-checked timestamps and a designed empty state when the catalogue is empty. |
| Explore is limited to page 1 and 50 listings. | `Empower18.tsx` requests `page: 1, pageSize: 50`; `Platform.tsx` also uses fixed page sizes. | Add typed pagination/infinite loading, URL-synced filters and back-button behavior. Test page boundaries, filter sharing and empty/loading/error states. |
| Dates are displayed as dates rather than countdowns. | `formatOpportunityDate` renders a locale date, and tracker cards use the same helper. | Add a shared countdown formatter with absolute-date fallback and source-last-checked display. Test timezone and expiration behavior. |
| Public SEO is incomplete. | `client/index.html` has title/description/Open Graph metadata after the first remediation, but there is no verified sitemap, robots file, pre-rendering or JobPosting structured data. | Add public route metadata, sitemap, robots and structured data only for verified opportunities. Add static route smoke tests and inspect generated HTML. |
| Career, support and notification content is not consistently source-backed. | Baseline audit and `Platform.tsx` identify local/static data. | Add curated-resource/career data contracts and admin review fields, or display empty states. Do not label static records live. |
| Display preferences only use browser storage. | `ProfileScreen` stores calm/larger text with `useStored`; profile schema has no preference fields. | Add a typed preference column/table and profile procedures, then test cross-device persistence and logout cleanup. |
| Tracker lacks dates, notes, calendar feed and stats. | Applications schema has stages/events/tasks, but the student workspace only changes stage. | Add stage dates/notes UI using existing records, then an authenticated `.ics` feed and season stats. Cover ownership and date correctness with server tests. |
| CV feedback is absent. | `CvBuilder.tsx` builds and previews structured CVs but has no rule-based feedback. | Add a non-AI, opt-in rule engine with line-level notes and deterministic tests. Keep AI assistance disabled pending safeguarding/DPIA approval. |
| Practice, interview prep, UCAS and cover letters are absent or placeholders. | Canonical workspace screens explicitly state persistence is unavailable. | Build only after data contracts and safeguarding review. Start with three deterministic practice drills and server-side scoring; feature-flag any public leagues, messaging, email or AI. |
| Data export and account deletion are not end-to-end. | Settings and schema do not expose verified export/deletion procedures. | Add authenticated procedures, confirmation UX, audit logging and tests across all student-owned tables before pilot use. |
| Operational monitoring is incomplete. | Structured auth logging and `/api/health` exist, but no error tracking, uptime alert or zero-catalogue alert is configured. | Add privacy-scrubbed error tracking and uptime/empty-catalogue monitoring after deployment ownership is confirmed. |

## Safeguarding and governance gates

The following must not be enabled by code alone: AI-generated feedback, direct mentor chat, email or push notifications to minors, public leaderboards with identifiable names, unsupervised adult contact, or collection of unnecessary sensitive information. Each requires a named owner, safeguarding review, DPIA/Children’s Code assessment, retention decision, abuse-reporting route and explicit feature-flag approval. The engineering plan will record these as awaiting approval rather than presenting them as available features.

The age policy is currently represented by the server onboarding validator allowing `16–17`, `18+` and `Prefer not to say`. This policy must be confirmed by the safeguarding lead before pilot operation, and the privacy notice/consent language must be reviewed for teen readability and UK GDPR requirements.

## Original phase gates

### Phase 0: plan approval

Deliver this document on `docs/engineering-plan`. Review scope, deployment ownership, source permissions, age policy and test-environment availability. No product implementation begins before approval.

### Phase 1: Stabilise P0

Create one branch and PR for security/broken behavior. Fix CSP, proxy-aware bounded rate limiting, safe redirects, deadline countdown/urgent state, Workopia workflow/source handling, encoding validation and the first Playwright/axe journeys. Add tests before or alongside every fix. Required commands: `pnpm check`, `pnpm test`, `pnpm build`, Playwright, axe and `git diff --check`.

External verification required before calling this phase passed: configured Supabase sign-up/sign-in/reset, Vercel deployment response, disposable Postgres/RLS suite, and source-permission review for Workopia.

### Phase 2: One product and repository cleanup

Migrate backed student capabilities into `/app/*`, redirect legacy routes, split the monolith, consolidate auth state, remove dead code/dependencies, clean generated files, update docs and make deployment configuration explicit. Add route and interactive-control tests. Run the three mandatory pnpm commands after each logical PR.

### Phase 3: Trustworthy live catalogue

Activate only approved sources. Add the public live count, closing-soonest list, source metadata, countdowns, pagination, URL filters, skeletons, expiration handling and public SEO. Confirm actual catalogue records and source terms before presenting live counts.

### Phase 4: Onboarding and accessible UX

Keep onboarding to four steps or fewer, persist answers once, land on live matches, add real next-step progress, server-backed display preferences, consistent empty/error/loading states, keyboard/screen-reader coverage and mobile screenshots at 360px.

### Phase 5: Approved reasons to return

Implement deadline notifications, tracker dates/notes/calendar/stats, deterministic CV feedback, UCAS/cover-letter persistence, three practice drills, interview preparation and action-based streaks. Put email, AI, direct mentoring and public leagues behind disabled flags pending approval.

### Phase 6: Production readiness

Add privacy-scrubbed error monitoring, uptime and zero-catalogue alerts, tested export/deletion, consent-based analytics, branch protection, required checks, preview deploys, teen-readable privacy content and the DPIA checklist. Confirm all external blockers with named owners.

## Original definition of done for each implementation PR

- For this repository, the user has explicitly authorized focused direct commits to `main`; never force-push and integrate remote changes first.
- A regression test fails on the old behavior and passes on the new behavior, or the PR records why a direct regression test is not technically possible.
- No reachable student screen uses fake or sample data.
- `pnpm check`, `pnpm test` and `pnpm build` pass with zero errors.
- Relevant Playwright, axe, database/RLS, encoding and deployment checks pass.
- Changed screens have desktop and 360px screenshots where visual behavior changed.
- Docs state what was verified, what depends on external configuration and what remains awaiting approval.

## Historical delivery checkpoints

Phase 0 was approved. Phase 1 was implemented and committed directly to `main` at `3203027` (`feat: stabilize security and browser quality gates`). Phase 2 was implemented directly on `main` and reached its validation checkpoint on 10 December 2026.

Phase 2 included canonical `/app/*` routing, legacy route redirects, removal of the obsolete student platform page, extraction of the protected admin surface to `client/src/pages/Admin.tsx`, removal of confirmed-unreferenced starter files and dependencies, and Playwright coverage for canonical button navigation and legacy redirects. The admin surface remains protected by the existing role gate; the student workspace routes intentionally remain reachable for public catalogue browsing and present sign-in prompts when account actions require authentication.

Phase 2 validation evidence:

- `pnpm check` — passed with zero TypeScript errors.
- `pnpm test` — 76 passed, 16 skipped because database/RLS tests require environment-dependent services.
- `pnpm build` — passed; Vite/Nitro emitted existing dependency annotation and chunk-size warnings only.
- `pnpm lint` — passed with zero errors and two existing React hook warnings.
- `pnpm check:encoding` — passed.
- `pnpm test:e2e` — 5 passed, including axe coverage and legacy-route redirect coverage.
- `git diff --check` — passed.

The external Supabase, production deployment, database/RLS, source-permission and GitHub Actions checks remain environment-dependent and are not claimed as locally verified. The Phase 2 checkpoint was reviewed from the supplied handoff and Phase 3 began on 10 December 2026.

### Phase 3 checkpoint: trustworthy live catalogue

- Added a public catalogue summary that counts only publishable, unexpired listings from active, healthy sources and returns up to five closing-soon records with only the fields needed by the landing page. The landing page now uses that live count, shows a truthful empty state and displays source, verification, freshness and official application details without static proof claims.
- The Explore screen now uses bounded 20-item server pagination. Search, route, category, type, district, sort and page are represented in the URL. Filter changes reset the page; invalid managed values are normalized after filter options load; out-of-range pages are replaced with the last valid page. Search updates use replace navigation, while filter and sort changes remain navigable through browser history.
- Explore rows and home cards show source, last-checked and verification timestamps. Details conditionally show verified status, source metadata, a safe original listing link, and a clear statement that Empower18 does not submit applications. Loading skeletons, error/retry and no-results states remain truthful.
- Database integration assertions now cover unsafe ingestion, expiry exclusion, source metadata, renewal, beyond-last-page totals, exclusion after source health degrades, and a saved listing marked unavailable when its source degrades. Parser tests cover malformed and repeated parameters, value bounds, preservation of unrelated campaign parameters, and page-reset behavior. Browser tests cover URL updates, search/sort state through back/forward navigation, the public catalogue empty/live state and 360px overflow.
- Source review: no production source was activated. GOV.UK remains deactivated pending contract and credential re-approval. Workopia remains disabled while permission is unconfirmed. Production source terms, source permissions, catalogue records and production database behavior were not verifiable from this sandbox.
- Validation: `pnpm check` passed; `pnpm test` passed (81 passed, 16 skipped); `pnpm build` passed; `pnpm lint` passed with two existing React hook warnings; `pnpm check:encoding` passed; `pnpm test:e2e` passed (7 tests); `git diff --check` passed. The disposable database publication test and database/RLS suites were skipped because `TEST_DATABASE_URL` is unset.
- Build output retains existing dependency annotation and large-chunk warnings. No deployment, migration, source activation or production verification was performed. Safeguarding-gated AI, messaging, email and public leagues remain disabled.
- This Phase 3 checkpoint does not claim external source permissions or production catalogue verification. Stop here and request approval before Phase 4.


### Phase 4 checkpoint: onboarding and accessible UX

- Replaced the previous multi-step browser-only onboarding with a four-step, authenticated flow. The shared strict Zod contract limits answers to supported age bands, Warwickshire districts, interests and routes; the profile name and existing answers prefill the form. One authenticated mutation saves the profile and student profile together in a database transaction. The signed-in home uses a new route-matched query over the published live catalogue and falls back to all published opportunities when no route preference is available; no sample opportunity data is introduced.
- Added saved-opportunity and application-tracker progress from account records. Display settings remain explicitly browser-local. Standardized actionable loading/error/empty/retry feedback for the home, Explore, opportunity detail and related results, tracker, CV and guides; added keyboard focus movement for workspace route changes and onboarding steps. The two previously identified React hook lint warnings are resolved.
- Added client-side route metadata with private-route `noindex`, canonical tags only when an explicit valid HTTPS origin is configured, and conservative `JobPosting` JSON-LD eligibility checks. Added robots exclusions/allows and build-time public asset staging into the actual `.output/public` directory. Sitemap generation is omitted when `VITE_PUBLIC_ORIGIN` is missing or invalid. Shared SEO safeguard tests are now included in Vitest discovery; a detail metadata regression test protects unavailable opportunity routes from generic workspace metadata overwrites.
- Browser coverage: 12 Playwright tests passed, including Explore at 360px with no horizontal overflow, public keyboard route focus, public/private client-side metadata, unavailable-detail noindex behavior, robots rules, and serious/critical Axe checks on landing and Explore. The Playwright environment uses placeholder Supabase credentials, so authenticated onboarding itself and cross-device persistence were not exercised end-to-end. These Axe checks cover the tested public screens, not every authenticated dialog or screen-reader scenario.
- Validation: `pnpm check` passed; `pnpm test` passed (99 passed, 16 skipped); `pnpm build` passed; `pnpm lint` passed with no warnings from project lint rules; `pnpm check:encoding` passed; `pnpm test:e2e` passed (12 tests); `git diff --check` passed. The skipped tests are database/RLS and automatic-publication integration checks requiring a configured disposable test database. Build output retains upstream dependency-annotation and large-chunk warnings.
- Raw HTTP inspection of the built static server returned 200 for `/`, `/app/explore`, and an unknown `/app/opening/<id>` route; the static server returns the same SPA shell for each, with an empty initial `#root`. The initial HTML has a generic title/description, no canonical, and no route-specific opportunity content or JSON-LD. Client-side metadata is therefore not crawler-side rendering, and an unknown detail is a soft 404 (200) until the application executes. Do not claim SEO readiness: server-rendered or committed prerendered public route HTML and true missing-detail 404 responses remain unresolved. `/robots.txt` returned 200 with private workspace exclusions and explicit public-route allows; with the public origin unset, `/sitemap.xml` was correctly omitted and returned 404. A public logo asset returned 200.
- Source/governance status: no source was activated and no production data, source permission, deployment or database behavior was externally verified. Workopia remains disabled pending permission; GOV.UK remains deactivated pending contract and credential re-approval. No production migration or external account change was performed.
- This checkpoint records the delivered Phase 4 work and validation, while explicitly retaining the initial-HTML/HTTP-status SEO limitation and external test-data gaps. Do not represent the current client-side metadata as full crawler SEO. Stop and request approval before Phase 5.

### Phase 5 checkpoint: private preparation and safe in-app deadlines

- Added deterministic CV checklist prompts derived from the current structured CV content. The prompts are transparent rules, not AI output, a quality grade, or an external review; regression tests cover empty, incomplete-evidence and ready-state content.
- Added an upcoming-deadlines panel to `/app/alerts`. It reads only the signed-in student's existing tracker records, includes dated opportunities in the next 30 days, sorts by deadline, observes persisted in-app/deadline reminder preferences, and links to the real opportunity detail. It does not create notifications or send email/push. Pure helper tests cover ordering, dates, horizon and invalid/missing dates.
- Email preferences are now disabled in the UI and cannot be set true through the authenticated tRPC procedure. Migration `0024_disable_student_email_preferences.sql` sets existing email preferences false and changes the database default; the Drizzle schema and migration journal are updated. This migration was not applied to hosted or production databases.
- Validation: `pnpm check` passed; `pnpm test` passed (106 passed, 16 skipped); `pnpm build` passed; `pnpm lint` passed; `pnpm check:encoding` passed; `pnpm test:e2e` passed (12 tests, including the existing 360px Explore and public Axe journeys); `git diff --check` passed. The 16 skips are database/RLS and publication integration tests requiring a configured disposable test database. Authenticated CV/Alerts rendering could not be exercised in the placeholder-credential browser environment. Build emits existing upstream annotation/chunk-size warnings and omitted absolute sitemap references because `VITE_PUBLIC_ORIGIN` is unset.
- Scope is intentionally limited to this safe increment: tracker note/task/history editing, calendar export and aggregate season statistics; UCAS/cover-letter/interview persistence; deterministic practice drills; and action-based streaks remain unimplemented. Email/push, AI, direct mentoring, public leagues and external source activation remain disabled/deferred. No production source, migration, notification sender or external account was activated or verified.
- The new preference migration requires review and execution against a disposable database before deployment; the existing RLS policies remain unverified here because no disposable database is configured. Do not treat this local validation as hosted migration or production verification. Stop here and request approval before Phase 6.

### Phase 6 checkpoint: application data export and readiness evidence

- Added authenticated `account.exportData`, with the owner ID derived only from the student session. Its application query scopes profile, student profile, saved opportunity, application, CV, pathway, mentoring request, notification, preference and resume-metadata reads to that owner; task and stage-event reads are restricted to application IDs already retrieved for that owner. Saved opportunity descriptions include current public opportunity details. Resume storage paths and binary file contents are not exported.
- Added a user-triggered JSON download in Profile with explicit scope and error feedback. The client clears the export query cache after success or failure. The export does not claim to include authentication-provider records, operational logs, backups or uploaded file contents. No account deletion procedure has been implemented.
- Added an unapproved teen-readable privacy notice draft and a DPIA/pilot checklist that names missing accountable roles as unassigned rather than inventing approvals. Added deployment documentation based on checked-in Docker, package, API health, CI and Vercel files; Vercel project configuration, real secrets, deployment behavior and monitoring are explicitly unverified.
- Validation: `pnpm check`, `pnpm build`, `pnpm lint`, `pnpm check:encoding`, `pnpm test:e2e` (12 passed) and `git diff --check` passed; local `pnpm test` passed (108 passed, 16 skipped). Router regressions cover authenticated owner derivation even when a foreign ID is passed and unauthenticated denial. Local built-server smoke checks returned the root shell (200), health (200 with `Cache-Control: no-store`), an empty unauthenticated `auth.me` result and public config without detected server-secret names. The smoke test exposed and fixed Express health caching and the production static-file path (`.output/public`). Build still reports upstream Zod annotation/chunk-size warnings and omitted absolute sitemap references because `VITE_PUBLIC_ORIGIN` is unset. The database/RLS tests skip locally without `TEST_DATABASE_URL`. Separately, CI run [#62](https://github.com/Anas300113/Empower18/actions/runs/48966457123) passed 124 tests with 0 skipped on a disposable PostgreSQL database, including the two-user profile/application/task RLS suite and CV/pathway ownership test. This CI evidence does not prove current production Supabase policies. Export-completeness coverage against disposable PostgreSQL and the authenticated browser export journey were not part of run #62 and remain open pending Phase 7 work.
- This is a Phase 6 increment, not a production-readiness sign-off. CI #62 provides disposable-database two-user RLS evidence but not production-policy verification; export completeness against disposable PostgreSQL and the authenticated browser journey were not tested in that run. Deletion, error-monitoring provider/redaction, uptime and zero-catalogue alert delivery, consent-based analytics, deployment smoke tests against a preview, branch protection and named release owners remain open. No external accounts, production data, migrations, monitors or deployments were changed.

### Phase 7 checkpoint: export completeness and RLS evidence

- Reviewed the supplied KT against the repository and GitHub. CI run [#62](https://github.com/Anas300113/Empower18/actions/runs/48966457123), on the Phase 6 commit, completed the CI disposable-Postgres setup and passed 124 tests with 0 skipped. Existing `student-toolkit.test.ts` already proves Student A cannot read or update Student B's CV and pathway rows. This is evidence for the CI schema and auth shim only, not production Supabase settings.
- Updated `PILOT-READINESS.md` and the Phase 6 evidence to link run #62, replace the obsolete RLS waiver, and require a production Supabase Security Advisor review plus `pg_policies` comparison before pilot acceptance.
- Added `server/_tests/rls/account-export.test.ts`. On an explicitly matching loopback `TEST_DATABASE_URL`/`DATABASE_URL`, it seeds Student A and B rows across every export category, asserts A's identifiers appear and B's identifiers never appear in A's serialized export, and checks resume paths are absent. A schema guard compares every public `user_id` table against the exported set or an explicit exclusion with a stated reason.
- Local `pnpm check`, `pnpm test` (108 passed, 18 skipped), `pnpm build`, `pnpm lint`, `pnpm check:encoding`, `pnpm test:e2e` (12 passed) and `git diff --check` passed. Locally, database-backed export and RLS tests skip because no disposable test database is configured. CI run [#63](https://github.com/Anas300113/Empower18/actions/runs/48968315509) passed on this commit: the disposable-Postgres suite passed 126 tests with 0 skipped, including both new account-export tests, and all 12 Playwright tests passed. This verifies the export query's A/B fixture coverage and current schema inventory against the CI database, not production data or policies.
- Remaining Phase 7 work: account deletion with two-user isolation and a documented backup-retention decision; signed-in browser export E2E with dedicated non-production credentials; database readiness/operational alerting; external Vercel/Supabase and production policy checks; and release controls. Monitoring/branch protection and governance sign-offs remain dependent on account/project owners and are not asserted here.

### Repository reconciliation: 13 December 2026

- The old Workopia snapshot-writing workflow named in the historical findings was already absent from `.github/workflows` at this review. Current workflows do not write listing snapshots. `data/sources/workopia/listings.json` has now been removed from the current tree because written republication permission is unconfirmed. Public Git history was not rewritten; historical listing content may remain retrievable from earlier commits. Workopia remains disabled pending written permission.
- The five dated root reports and original `plan.md` are now under `docs/archive/`. Their contents are preserved as dated evidence and are not current operational instructions.
- The unreachable seven-step onboarding and placeholder letter/UCAS screens have been removed. Unsupported `/app/letter` and `/app/ucas` paths render the workspace not-found state. Landing tiles now open Explore with valid route/type filters. Four explicit `any` annotations in `Empower18.tsx` were removed.
- Auth session restoration and the Supabase state-change listener are shared through one app-level auth context/store. A regression test verifies that concurrent subscribers share one listener and that it is removed after the final subscriber leaves.
- The README and backlog now reflect current routes, checks and open decisions. The MIT package declaration remains unchanged because licensing intent has not been confirmed and no `LICENSE` file exists.
- GitHub Actions CI run [#65](https://github.com/Anas300113/Empower18/actions/runs/49095633750) passed for commit `2080bc2`, including the configured disposable-Postgres, test, build and Playwright workflow steps. This does not verify production Supabase policies or hosted deployment settings.
- Removed confirmed-unused UI wrapper files and their packages (`cmdk`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `recharts`, `vaul`), plus unused form/date/animation dependencies. Kept `h3` for the Nitro API and upgraded the used `superjson` to 2.2.7. Vitest is now 5.1.2; Vite and Node satisfy Vitest 5's documented minimums. The container uses Node 22 while CI uses Node 24, so deployment-owner alignment remains open.
- Local validation on this reconciliation: `pnpm check` passed; `pnpm test` passed (109 passed, 18 skipped for missing disposable DB/config); `pnpm build` passed; `pnpm lint` passed; `pnpm check:encoding` passed; `pnpm test:e2e` passed (14 tests); and `git diff --check` passed. The Impeccable detector returned no findings for the changed landing/workspace UI. The database-backed skips are not production database evidence.
- Remaining external or governance decisions include source permission and credentials, production Vercel/Supabase settings and policies, repository licensing, branch protection, monitoring recipients, backup retention, safeguarding approvals and pilot sign-off. No such settings were changed or inferred by this repository update.
