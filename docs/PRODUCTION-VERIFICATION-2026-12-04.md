# Empower18 production and catalogue verification

**Verification date:** 4 December 2026

This is an evidence record, not a production approval. All database queries in this review were read-only. No migration, deployment, sync, email, or production data write was performed.

## Supabase

The authorized Supabase project is `nasefnbffsdxzjplzfmh`, status `ACTIVE_HEALTHY`, region `eu-west-1`, PostgreSQL 17.11. The live public schema has RLS enabled on the existing tables.

The live database has applied migrations through the opportunity-ingestion changes, but it does not contain the repository's `cv_documents` table or the new `0017_content_pathways_mentoring` tables. The live table inventory includes 1,101 opportunities, 1,096 opportunity organisations, 5 opportunity sources, 25 sync runs, and 1 verification-history record. It has no student profiles or CV rows yet.

This means the current repository migrations remain unapplied in production. Applying them requires a separately approved production change window and post-migration two-user RLS verification.

## Vercel

The linked Vercel project is `empower18` (`prj_LZKZkeORTNBnQsiWInSMOZh7IfJb`) under the `anas300113's projects` team. It has production domains including `empower18.vercel.app`. The latest production deployment is `READY` but points to commit `50161113eaec5133848b0ad7c9e6de21ebf2c93a`, which predates the current uncommitted CV/content implementation. The project is not live in the sense of the current checkout being deployed; the provider reports `live: false` while retaining a ready production deployment. SSO protection is enabled for non-custom domains.

Deployment configuration is therefore partially verified, not complete. A safe next step is to commit and review the changes, verify Vercel environment variables and Supabase URLs in the project settings, run a preview deployment, and only then approve production promotion.

## Workopia source and permission

The live source record is active and marked healthy, with a permitted-use note stating that public Workopia listings may be used for discovery and require administrator verification before publication. That field is an Empower18 record, not evidence of a bilateral permission grant.

The Workopia repository describes a daily, hand-picked public listing snapshot and links back to Workopia. It does not expose an obvious repository `LICENSE` file in the checked path. Workopia's terms page identifies HREAAI PTY LLC as the owner but the extracted terms page did not provide a clear licence grant for republishing listings in a youth service. Formal permission, attribution wording, takedown contact and any rate/automation conditions remain unconfirmed.

References: [Workopia repository](https://github.com/workopia/UK-Graduate-Jobs), [Workopia README](https://raw.githubusercontent.com/workopia/UK-Graduate-Jobs/main/README.md), [Workopia terms](https://workopia.io/terms).

## Opportunity catalogue review

The live grouped review returned:

- 685 draft records, all missing a deadline or expiry, age fields and local/remote location evidence.
- 244 pending-review records with the same missing-field pattern.
- 167 closed records.
- 5 published records.

The published records had explicit age ranges, Warwickshire districts and deadlines, but their `canonical_url`, `external_application_url` and `next_review_at` values were null in the live result. This conflicts with the repository's publication-safety assumptions and means the live catalogue should not be treated as pilot-ready. The bounded duplicate checks found no duplicate canonical URLs and no duplicate published titles, but those checks do not substitute for opening every official application link.

The five published records and source records still require manual review for:

- official application URL and canonical source URL;
- current eligibility and age range;
- actual deadline or rolling status;
- Warwickshire relevance or remote eligibility;
- attribution and permitted-use evidence;
- next review date and takedown route.

## Decision

Production configuration is identifiable but not fully verified. The current database and deployment are behind the repository. The catalogue is not safe to promote to a youth pilot until the production migrations, source permission, URL evidence and manual listing review are approved.
