# Empower18 release guide for PRs 15–21

Use this guide with the [production change checklist](PRODUCTION-CHANGE-CHECKLIST.md). Repository verification covers code and disposable data. Record hosted deployment, database, backup and safeguarding decisions separately.

## What changes for students and operators

| Change | How to verify |
|---|---|
| [#15](https://github.com/Anas300113/Empower18/pull/15) reconciles the backlog and pilot gates | Use the [current backlog](../TODO.md) and [pilot checklist](PILOT-READINESS.md). Earlier engineering checkpoints describe their original dates. |
| [#16](https://github.com/Anas300113/Empower18/pull/16) restricts public response fields and guest search | In a disposable environment run [guest access tests](../server/_tests/guest-access.test.ts) and [HTTP limit tests](../server/_core/guest-search.test.ts). Check that valid source links remain visible while reviewer identities, private evidence and suppression reasons stay out of public payloads. |
| [#17](https://github.com/Anas300113/Empower18/pull/17) adds read-only policy comparison | The deployment owner follows the [RLS checklist](PRODUCTION-RLS-CHECK.md) against the precise release commit. Resolve every difference and review disabled tables even on a match. |
| [#18](https://github.com/Anas300113/Empower18/pull/18) removes unreachable components and packages | Use a frozen install. Check the not-found button, toast UI, health and tRPC endpoints. Keep Radix Slot and the direct h3 imports. |
| [#19](https://github.com/Anas300113/Empower18/pull/19) changes public HTML and HTTP statuses | Check the route matrix below in the generated Nitro and Vercel builds. |
| [#20](https://github.com/Anas300113/Empower18/pull/20) syncs calm mode and larger text | Requires migration 0030 before activating this application version. Follow the database gate below. |
| [#21](https://github.com/Anas300113/Empower18/pull/21) proposes [account deletion](ACCOUNT-DELETION-DESIGN.md) | Design review only. No delete button, deletion endpoint, worker or change to retention policy ships here. |

## Guest contract

The public tRPC procedures are `auth.me`, `auth.logout`, `profile.me`, `system.health`, `resources.list`, `opportunities.summary`, `opportunities.filters`, `opportunities.list`, `opportunities.getById` and `opportunities.related`. The identity procedures return anonymous state for guests. Administrative APIs remain protected.

Each anonymous `opportunities.list` operation counts, including pagination, filtering and each member of a batch. The allowance is 30 per IP per 60-second window per running instance. An excess operation returns HTTP 429 with `Retry-After` in seconds. A mixed batch preserves successful sibling results. Users on shared networks can share a limit. Separate instances have separate counters. Keep proxy trust settings under review if hosting changes.

## Deployment and smoke checks

1. Record the release SHA, operator, prior compatible deployment, backup evidence and rollback owner. Use a clean checkout and [disposable test setup](testing-and-scheduling.md). Run `pnpm install --frozen-lockfile` and `pnpm verify`. Keep all test URLs on loopback.
2. Resolve the database gate below before promoting any build containing #20. A Git merge may trigger a deployment. Confirm sequencing in the hosting project.
3. Build with the intended HTTPS `VITE_PUBLIC_ORIGIN`. An invalid or absent origin omits the canonical links and sitemap. Check the original logo, robots policy and sitemap in the final output. Avoid a hosting-wide rewrite to the landing page.
4. Run the following checks against an authorised preview. Use fixture accounts there. Record the deployment ID and observed statuses. Keep source activation, syncs, external messaging and account deletion outside the release.

| Request | Expected result |
|---|---|
| `/`, `/app/explore?q=health`, `/app/guides` | HTTP 200 and distinct headings, titles and descriptions with JavaScript disabled. With JavaScript, verify search history, original links and no guest sign-in redirect. Catalogue and guide records load in the browser. |
| `/app/tracker`, `/support`, `/admin/diagnostics` | Existing application shell, redirects and role checks. No landing page substitution. |
| Unknown page, unknown workspace path, unsupported letter or UCAS path | GET and HEAD return 404. The browser shows the existing not-found view. |
| `/app/opening/<id>` | Published returns 200. Missing, malformed or unpublished returns 404. A database failure returns 503. Simulate failures locally only. |
| `/api/health`, `/robots.txt`, `/empower18-bear-logo.png` | 200 with the correct content type and complete body. Missing assets return 404. |

## Database gate for display settings

- Confirm both the migration ledger and schema through 0029. Obtain a specific approved change window and recoverable backup before a hosted migration. The named operator reviews [0030](https://github.com/Anas300113/Empower18/pull/20/files) and applies only outstanding, ordered migrations using the established deployment process. Never point the disposable bootstrap, grants or verification suite at a hosted database.
- Verify `public.display_preferences` has a single `user_id` primary key referencing Auth users with cascading deletion, two non-null booleans defaulting to false, RLS enabled and an owner policy for authenticated users with both read and write predicates. Verify grants and policy parity. Missing 0030 can break account export as well as preference requests.
- In isolated testing, sign in with legacy browser settings. Check that account choices win, explicit false survives and confirmed imports clear only the two settings keys. Test a second device, a second account, failed import and retry, failed toggle rollback, logout and export isolation. The version 1 JSON export gains a `displayPreferences` array with zero or one row. Guests continue to use browser storage.
- If a release check fails, pause promotion or revert the application to the previous compatible deployment. Keep the additive table and saved settings. Recheck the public routes, login and export. Do not drop the table or republish disabled sources as a rollback step.

## Evidence to retain

Record the release and CI links, test environment, preview results, migration history, backup reference, RLS review, unresolved findings, decision and owner in the restricted change record. Keep private exports, database snapshots, tokens and credentials out of Git. Pilot approval remains a separate organisational decision.
