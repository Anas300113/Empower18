# Safe provider source onboarding

Use the admin-only `admin.sources.onboard` mutation for Ashby, Greenhouse, Lever, or Workopia. Supply the rights-holder's actual name (at least two characters), a durable reference to written permission, the grant date (valid and not in the future), and bare DNS allowlists for canonical and application destinations. Domain values cannot include a URL scheme, wildcard, port, path, or credentials. The reference should identify written permission for the intended retrieval and republication use and remain accessible to reviewers.

Newly onboarded sources always start inactive, with automatic publication disabled and reliability `unknown`. Creation does not grant publication permission. Activation is a separate audited administrator action; the general source editor cannot set `isActive=true`. Activation currently requires rights-holder name, permission evidence reference and grant date, plus nonempty canonical and application-domain lists. Activation does not enable automatic publication or establish source health.

## Admin procedure

1. Confirm written rights-holder permission and record the exact holder, evidence reference and date.
2. Call `admin.sources.onboard` with `name`, `provider`, `rightsHolderName`, `permissionEvidenceReference`, `permissionGrantedAt`, `approvedCanonicalDomains`, and `approvedApplicationDomains`; provider identifiers are described below.
3. Review the created inactive source and per-source connector configuration.
4. Call `admin.sources.dryRun` with the source UUID. This makes read-only fetches of that provider and read-only HEAD checks only for HTTPS URLs on approved hosts. It writes no opportunities, organisations, source changes, sync runs, audit rows, or verification history. Page count is capped at 20, page size at 50, total records at 1,000, each raw provider JSON response is streamed with a 256 KiB cap, and destination checks run at most five concurrently. Redirects are followed manually only across HTTPS approved hosts; invalid, excessive, or off-allowlist redirects fail closed.
5. Interpret the result in two layers. Per-record `rejectionReasons` describes listing eligibility: content, HTTPS canonical/application URLs on approved domains, the location rule in `docs/AUTOMATIC-PUBLICATION-POLICY.md`, explicit valid age range, future deadline/expiry, and classification review. `sourceBlockers` separately identifies source-level conditions such as inactive source, non-healthy reliability, incomplete rights-holder permission evidence/grant date, and automatic publication disabled (the default). `complete: true` means pagination ended; if `complete: false`, the page cap was reached while more data remained, so `eligibleIfSourceGatesClearedCount`, `wouldPublishCount`, `fetchedCount`, and `records` describe only the scanned prefix and must not be interpreted as source-wide totals. The two counts otherwise describe listings that passed listing-level checks and listings that would publish under current source gates; `wouldPublishCount` is zero whenever a source blocker remains. A dry-run does not activate or modify anything.
6. Correct metadata or provider data, rerun dry-run, and separately consider activation and any policy decision to enable auto-publication. Keep both actions explicit. Manual-only Workopia is not fetchable by dry-run or automated sync.

The route is behind `adminProcedure`; no unauthenticated CLI or browser route is added.

## Exact provider configuration

The public board/company identifier is per-source configuration, not a credential. `admin.sources.onboard.boardName` is required for Ashby, Greenhouse and Lever:

| Provider | `connectorId` | Per-source config | Provider fetch host |
| --- | --- | --- | --- |
| Ashby | `ashby` | `connectorConfig.boardName` (required separately for each source) | `api.ashbyhq.com` |
| Greenhouse | `greenhouse` | `connectorConfig.boardToken` (the `boardName` input) | `boards-api.greenhouse.io` |
| Lever | `lever` | `connectorConfig.company` (the `boardName` input) | `api.lever.co` |
| Workopia | `workopia` | fixed feed; no board identifier | `raw.githubusercontent.com` |

Do not configure or depend on a global `ASHBY_BOARD_NAME`. Existing Greenhouse/Lever resolver environment defaults (`GREENHOUSE_BOARD_TOKEN`, `LEVER_COMPANY`) are legacy fallback behavior for records without per-source values; new onboarded sources use their own database configuration. No environment variable is required for the public provider board identifiers. If provider API credentials are introduced later, keep them in server-only secret storage, never in connector config sent to clients. The server deployment's onboarding metadata consists of database source fields and the allowlists described above; do not put evidence, credentials, or private tokens in `.env`.

Workopia remains manual-only; do not change that behavior or enable its automation. The onboarding flow creates it inactive and requires evidence, but no Workopia source is to be activated unless written rights-holder permission is independently verified. Manual-only sources are ineligible for connector dry-run and automated sync.

## Migration

`drizzle/migrations/0026_safe_provider_source_onboarding.sql` adds nullable evidence metadata columns without changing existing records. Apply only through the reviewed migration process against an approved target. The disposable test harness lists migration files present in this worktree; `_journal.json` does not define that CI list. No production database connection or write is part of this change.
