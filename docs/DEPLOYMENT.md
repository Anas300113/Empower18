# Empower18 deployment notes

**Status: repository guidance, not deployment verification.** The production provider, project settings, environment values, database service and deployment owner must be checked in the corresponding accounts before release.

## Build and container entry point

The repository's explicit container path is the root `Dockerfile`: Node.js 22, pnpm 10.18, `pnpm install --frozen-lockfile`, `pnpm build`, then `node dist/index.js`. CI currently uses Node.js 24. Vitest 5 requires Node.js 22.12 or later; both checked-in build paths meet that minimum, but they use different Node major versions. Align these versions only after the deployment owner chooses the supported production runtime and the container has been smoke-tested. The build places static files in `.output/public`; the Express entrypoint serves that directory. The server listens on `PORT` (default `3000`) at `0.0.0.0`. Local smoke checks of the built server returned the root shell (200), health (200 with `Cache-Control: no-store`), an empty unauthenticated `auth.me` result, and public configuration without matches for server-secret names. These checks used local placeholder configuration, not hosted credentials.

The [Vite build](../vite.config.ts) pre-renders landing, Explore and Guides. The checked-in `vercel.json` contains only the schema declaration and no build/output/functions configuration. Nitro API routes and the Vercel maintenance adapters exist in source, but this file alone does not establish how the production project builds or routes requests. Confirm the actual Vercel project settings and deployment logs before treating Vercel as the supported deploy target.

`app.config.ts` contains a Manus CDN logo URL and has no import or reference from the application source. It appears to be project-tooling metadata rather than an app runtime asset. The student-facing interface uses local Empower18 branding; the CDN URL was not changed because its tooling ownership is not established here.

## Runtime configuration

Configure secrets through the deployment provider's secret manager, never source control. The application requires:

- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` for server authentication/authorization. The browser build also reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; only publishable credentials belong in browser assets.
- `DATABASE_URL` for runtime PostgreSQL queries. `DATABASE_POOL_MAX`, `DATABASE_IDLE_TIMEOUT` and `DATABASE_CONNECT_TIMEOUT` are optional tuning settings; the code defaults the pool maximum to one when `VERCEL` is set and ten otherwise.
- `PORT` may be set by the host; the server defaults to `3000`.
- `VITE_PUBLIC_ORIGIN` is an optional build-time HTTPS origin for absolute canonical and sitemap references. If it is absent or invalid, the build intentionally omits those absolute references.

To verify the live Supabase target, an owner should inspect `SUPABASE_URL` (or the optional `SUPABASE_PROJECT_REF`) in the selected deployment's protected environment settings and compare its project ref with the administrator-only, read-only `/admin/diagnostics` page. The page exposes only that ref—not the project URL, publishable/service keys, tokens, or raw sync errors—and lists configured source active state plus the latest recorded sync status, timestamps, and counts. It reads existing database records and performs no sync or writes. The deployment environment remains the source of truth; do not copy secret values into tickets or this repository.

Source-specific credentials and maintenance secrets are optional and must remain absent until the source or maintenance feature is explicitly approved and configured. Do not add Workopia credentials or activate a source on the basis of this document.

Database migrations are an operator-controlled step using `MIGRATION_DATABASE_URL` (preferred for direct connections) or `DATABASE_URL`. Review each ordered SQL file against the target first. Do not run migrations as an implicit application startup step. In particular, migration `0024_disable_student_email_preferences.sql` has not been applied to any hosted database by this work.

## Health and smoke checks

Follow the [monitoring runbook](MONITORING.md) for the optional server-only `SENTRY_DSN`, the independent health and catalogue probes, and recovery checks. No browser CSP additions are required.

`GET /api/health` returns HTTP 200 with `{"status":"ok"}` and `Cache-Control: no-store`. It is a process/route liveness response; it does not test PostgreSQL, Supabase Auth, opportunity sources, email delivery or end-user sign-in. No uptime provider or alert destination is configured by this repository.

After a preview deployment, an operator should verify `/`, `/api/health`, `/api/platform/config.js`, `/api/trpc/auth.me`, a public `/app/explore` journey, and an authenticated profile/export journey with a test account. Confirm that no secret appears in the public configuration response and inspect route status/content. Check the [status matrix](RELEASE-15-21.md) including 404s and the read-only [RLS comparison](PRODUCTION-RLS-CHECK.md).

## CI and release controls

`.github/workflows/ci.yml` defines a disposable PostgreSQL service, applies checked-in migrations, grants test-role privileges, and runs typecheck, lint, encoding, unit/RLS tests, build, Playwright and `git diff --check` for pushes to `main` and pull requests. Actual GitHub Actions success, branch protection, required-check settings, preview deployment and rollback behavior must be confirmed in GitHub/Vercel. Use a pull request and wait for the required verify check against current main. Before merging #20, confirm migration 0030 is in place or automatic promotion is paused.

## Unverified release gates

This repository does not prove current production environment values, hosting regions, database/RLS state, backup recovery, uptime alert delivery, source permissions, error-monitoring configuration, deployment ownership or operational response coverage. Record a named owner and dated evidence for each before a pilot. A local build or a healthy liveness endpoint alone is not production readiness.
