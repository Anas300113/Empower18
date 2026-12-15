# Workopia integration

Empower18 can use the public Workopia UK Graduate Jobs snapshot as an opportunity source. The source currently provides active UK graduate, entry-level, internship, and apprenticeship listings with stable IDs, title, employer, location, skills, salary display, posting date, category, tier, and a Workopia application URL.

The integration is review-gated. The `workopia` connector validates the remote JSON schema and maps records into Empower18's canonical opportunity model. The shared ingestion service writes imported records as unpublished drafts; an administrator must verify and publish them. A changed or previously closed record is moved back to `pending_review` rather than being silently republished.

## Connector mapping

- `tier` and title map to `apprenticeship`, `internship`, `traineeship`, or `full_time`.
- `tier` maps to the `Apprenticeship`, `Internship`, `Graduate`, or `Entry-level job` route where applicable.
- Workopia's stable `id` is used as `sourceRecordId` and the Workopia job URL is retained as both canonical and application URL.
- Employer, location, skills, salary display, and posting date are preserved where the canonical schema supports them.
- Workopia's compact snapshot does not include a full job description or guaranteed closing date, so the connector creates a short provenance-preserving summary and instructs applicants to confirm the live advert before applying.

## Configure the source

Create one active `opportunity_sources` row with:

- `name`: `Workopia UK Graduate Jobs`
- `organisation`: `Workopia`
- `type`: `api`
- `official_url`: `https://workopia.io/graduates/united-kingdom`
- `api_endpoint`: `https://raw.githubusercontent.com/workopia/UK-Graduate-Jobs/main/.github/scripts/listings.json`
- `connector_id`: `workopia`
- `retrieval_schedule`: `hourly` (the scheduled production workflow runs once per hour; configure a lower frequency if the rights-holder requires it)
- `permitted_use`: `Public Workopia listings snapshot; preserve source attribution and verify listings before publication.`
- `terms_of_service_url`: `https://workopia.io/terms`

The existing `Opportunity sync` workflow imports active sources hourly (`0 * * * *`). This is the expected polling cadence, subject to written provider approval; configure a lower provider-requested limit where applicable. Do not poll or activate Workopia until written approval explicitly covers the hourly cadence or an agreed lower limit as well as republication scope. Workopia must be ingested by that server-side connector into the reviewed opportunity tables. Empower18 does not commit or republish a Workopia snapshot in its public repository, and no workflow has permission to write third-party listing data.

Before activation, the deployment owner must attach written permission evidence to the source record. If permission is not confirmed, keep the source inactive or manual-only. No Workopia API key is needed for the connector.
