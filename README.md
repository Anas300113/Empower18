# Empower18

Empower18 is a Warwickshire-focused platform for young people aged 16–18 to discover opportunities, compare post-18 routes, prepare applications and take a practical next step. The product represents university, apprenticeships, T Levels, further education, vocational routes, direct employment and entrepreneurship without assuming that one route is right for everyone.

The current application includes Supabase Auth, PostgreSQL through Drizzle, Express/tRPC procedures, source-aware opportunity ingestion and publication controls, saved opportunities, a private application tracker, onboarding persistence, admin audit workflows and a structured private CV builder at `/tools/cv`.

## Development commands

- `pnpm install --frozen-lockfile`: install the locked dependencies.
- `pnpm dev`: run the Express/tRPC development server; honors `PORT` (default 3000).
- `pnpm build`: build the client and production server bundle.
- `pnpm start`: serve the production bundle.
- `pnpm check`: run TypeScript without emitting files.
- `pnpm test`: run Vitest application tests.
- `pnpm db:migrate`: apply checked-in migrations to the configured migration database.
- `pnpm db:push`: generate and apply Drizzle changes; review generated SQL before use.

## Configuration and safety

Runtime access uses `DATABASE_URL`; migrations can use a separate `MIGRATION_DATABASE_URL`. Supabase Auth uses server-only `SUPABASE_SECRET_KEY` and browser-safe `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY`. Opportunity connectors resolve credentials on the server. Never put production secrets in the repository or browser bundle.

The `0016_cv_documents.sql` migration adds private structured CV documents and an `auth.uid() = user_id` RLS policy. Apply and test it against a disposable database before applying it to production. RLS tests only run when `TEST_DATABASE_URL` points to a disposable database; never point them at production.

Published opportunities must retain a source, official URL, verification evidence, eligibility data and review information. The application does not submit applications for students. Mentoring, email, AI assistance, impact measurement and pilot deployment remain gated by additional technical, organisational and safeguarding approval.

## Documentation

- [`docs/EMPOWER18-BASELINE-AUDIT.md`](docs/EMPOWER18-BASELINE-AUDIT.md): current feature truth and risks.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): system boundaries and the CV vertical slice.
- [`docs/SAFEGUARDING-AND-PRIVACY.md`](docs/SAFEGUARDING-AND-PRIVACY.md): technical safeguards and review questions.
- [`docs/PILOT-READINESS.md`](docs/PILOT-READINESS.md): pilot gates and external blockers.
- [`docs/THIRD_PARTY_NOTICES.md`](docs/THIRD_PARTY_NOTICES.md): upstream research, licenses and reuse decisions.
- [`TODO.md`](TODO.md): prioritised remaining delivery work.
