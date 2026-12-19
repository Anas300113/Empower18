# Empower18

[Release guide for PRs 15-21](docs/RELEASE-15-21.md) covers guest access, public routes, database prerequisites and rollback.

[![CI](https://github.com/Anas300113/Empower18/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Anas300113/Empower18/actions/workflows/ci.yml)

Empower18 helps young people aged 16–18 discover opportunities across the UK, compare post-18 routes, prepare applications and take a practical next step. It represents university, apprenticeships, T Levels, further education, vocational routes, direct employment and entrepreneurship without assuming that one route is right for everyone.

The student workspace is under `/app/*`. The current application includes Supabase Auth, PostgreSQL through Drizzle, Express/tRPC procedures, source-aware opportunity ingestion and publication controls, saved opportunities, a private application tracker, authenticated onboarding, admin audit workflows and a structured private CV builder at `/app/cv`.

## Run locally

1. Install Node.js 22 or later and pnpm 10.18 or later.
2. Install dependencies with `pnpm install --frozen-lockfile`.
3. Copy `.env.example` to `.env` and supply values for a development database and Supabase project. Do not use production secrets for local tests. Keep `SUPABASE_SECRET_KEY`, database credentials and connector credentials server-side; only the `VITE_` publishable settings are bundled for the browser.
4. Apply migrations to a development database with `pnpm db:migrate` after checking `MIGRATION_DATABASE_URL`.
5. Start the app with `pnpm dev` and open `http://localhost:3000`.

The checked-in environment file contains placeholders. It is not a working credential set. Do not point migrations, RLS tests or local development at production.

## Development commands

- Run `pnpm verify:staged` before committing. To enable the versioned Git hook in this checkout, use `git config --local core.hooksPath .githooks` after checking for existing hooks.
- `pnpm check:structure` checks migration order, the production import graph, workspace loading boundaries, auth ownership and formatting for the workspace and verification code.
- `pnpm verify` runs all checks including database and browser suites. Use the [dedicated local database](docs/testing-and-scheduling.md), set only `TEST_DATABASE_URL` and install Chromium with `pnpm exec playwright install chromium`. The build uses local test auth settings. Rebuild with deployment settings before distribution.
- `pnpm check`: TypeScript validation.
- `pnpm test`: Vitest application and shared tests.
- `pnpm build`: production client/server build and public SEO asset staging.
- `pnpm lint`: ESLint.
- `pnpm check:encoding`: UTF-8 and mojibake scan.
- `pnpm test:e2e`: Playwright browser journeys; Chromium must be installed.
- `pnpm test:rls:bootstrap`, `pnpm db:migrate`, and `pnpm test:rls:grant`: prepare an explicitly disposable PostgreSQL database for RLS tests.
- `pnpm start`: serve the production bundle.

CI runs the typecheck, lint, encoding check, Vitest suite, production build, disposable-Postgres/RLS tests and Playwright journeys. Passing CI does not verify production Supabase policies, source permissions, deployment configuration or monitoring.

## Data and safety

Published opportunities must retain a source, official URL, verification evidence, eligibility data and review information. The app does not submit applications for students. Workopia has no confirmed republication permission and is disabled pending written evidence; its old listing snapshot has been removed from the current tree, but remains in prior public Git history. No third-party source should be enabled without explicit permission and operator approval. GOV.UK credentials and current source terms also require confirmation before activation.

The live catalogue count and hosted database state are environment-dependent. Do not represent an empty or unverified catalogue as populated. Mentoring, email, AI assistance, analytics and pilot deployment remain gated by technical, organisational and safeguarding approval.

## Known limits

The build pre-renders landing, Explore and Guides with route metadata. Live listings and resources load in the browser. Set `VITE_PUBLIC_ORIGIN` to a valid HTTPS origin at build time for canonical links and the sitemap. Express and Nitro return HTTP 404 for unknown paths and unavailable listings. A failed listing lookup returns 503. Full listing content is still client-rendered.

Migration `0030` adds owner-only display preferences. Guests use browser storage. After sign-in, existing account settings win over browser values. The app clears the two browser keys after confirming persistence. Account exports include `displayPreferences`.

Account export exists. Account deletion is [design only](docs/ACCOUNT-DELETION-DESIGN.md). Season statistics, cover-letter tools, practice drills and interview preparation remain unimplemented.

### UCAS personal statements

From **Build**, choose **UCAS personal statement** (`/app/ucas`). Students can keep three named, private drafts. The editor autosaves incomplete and over-limit work. Wait for **Saved** before leaving. If a save fails, keep the tab open and choose **Try again**. If another tab has saved a newer version, preserve any unsaved edits before reloading. The app never submits answers to UCAS.

The [UCAS guidance](https://www.ucas.com/applying/applying-to-university/writing-your-personal-statement/the-new-personal-statement-for-2026-entry) sets a minimum of 350 characters per answer and 4,000 across the three answers, including spaces. The editor counts line breaks and excludes the draft title and prompts. Copy and print unlock when the answers fit. Paste each answer into its own UCAS field and check the final counts there.

The deployment owner must review and apply [0032](drizzle/migrations/0032_ucas_drafts.sql) after tracker migration 0031 before deploying this version. Both the editor and the private account export (`ucasDrafts`) read the new table. Check owner isolation with two disposable accounts. If rolling back the application, retain the table and saved drafts.

The package manifest declares MIT, but the repository has no `LICENSE` file. The repository owner must confirm licensing intent before a legal license file or alternative package setting is chosen. Branch protection, required checks, production monitoring and hosting settings are external account configuration and have not been changed or verified by this repository work.

## Documentation

- [Error monitoring and catalogue alerts](docs/MONITORING.md) covers optional server-side Sentry configuration, privacy safeguards, uptime checks and empty-catalogue response.

- [`docs/ENGINEERING-PLAN.md`](docs/ENGINEERING-PLAN.md): implementation evidence and remaining plan.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): system boundaries and data flows.
- [`docs/SAFEGUARDING-AND-PRIVACY.md`](docs/SAFEGUARDING-AND-PRIVACY.md): technical safeguards and review questions.
- [`docs/PILOT-READINESS.md`](docs/PILOT-READINESS.md): pilot gates and external blockers.
- [`docs/THIRD_PARTY_NOTICES.md`](docs/THIRD_PARTY_NOTICES.md): upstream research, licensing and reuse record.
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md): checked-in deployment paths and unknown hosted settings.
- [`docs/archive/README.md`](docs/archive/README.md): index of superseded dated reports.
- [`TODO.md`](TODO.md): current prioritized backlog.
