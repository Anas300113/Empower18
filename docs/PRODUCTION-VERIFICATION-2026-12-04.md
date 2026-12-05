# Empower18 production and catalogue verification

**Verification started:** 4 December 2026
**Final deployment verification:** 5 December 2026
**Repository commit:** `b083fcb7a9dcd786ba3ead7f48b593cbb179b45c`

This is an evidence record, not a safeguarding or production-approval decision. Database verification was read-only after the authorised migrations were applied. No production opportunity data was overwritten, and no external email, notification or live sync was triggered by this verification.

## Supabase

The authorised Supabase project is `nasefnbffsdxzjplzfmh`. It was verified as `ACTIVE_HEALTHY`, in `eu-west-1`, running PostgreSQL 17.11.

The following repository migrations were applied through the authorised production migration workflow and then confirmed in Supabase migration history:

- `cv_documents` — version `20261205140236`.
- `content_pathways_mentoring` — version `20261205140245`.

The following tables were verified in production with RLS enabled:

- `cv_documents`;
- `curated_resources`;
- `pathway_plans`; and
- `mentoring_requests`.

The new tables contained zero rows at verification time. No disposable database or two-user RLS test was run because the user explicitly waived the disposable `TEST_DATABASE_URL` requirement. This remains a test-evidence limitation and is not reported as a passed isolation test.

## Vercel

The linked Vercel project is `empower18` (`prj_LZKZkeORTNBnQsiWInSMOZh7IfJb`) under the authorised team. The production deployment is:

- Deployment ID: `dpl_5SqxQPH4nsLSVEZQT8dx1Rg89tTW`.
- Target: `production`.
- State: `READY`.
- Commit SHA: `b083fcb7a9dcd786ba3ead7f48b593cbb179b45c`.
- Framework: Nitro.
- Region: `iad1`.

Production aliases are `https://empower18.vercel.app`, `https://empower18-anas300113s-projects.vercel.app` and `https://empower18-git-main-anas300113s-projects.vercel.app`. The preview deployment from the same implementation commit also reached `READY`.

The live health endpoint `https://empower18.vercel.app/api/health` returned `{"status":"ok"}`. This verifies service reachability, not authenticated role journeys or accessibility.

## Git

The local working tree was clean. Local `HEAD` matched `origin/main` at `b083fcb7a9dcd786ba3ead7f48b593cbb179b45c`. The existing upstream Workopia data-sync commit was preserved; no force-push was used.

## Workopia source and permission

The live source record is active and marked healthy, with an internal permitted-use note stating that public Workopia listings may be used for discovery and require administrator verification before publication. That field is an Empower18 record, not evidence of a bilateral permission grant.

The Workopia repository describes a daily, hand-picked public listing snapshot and links back to Workopia. It does not expose an obvious repository `LICENSE` file in the checked path. Workopia’s terms page identifies HREAAI PTY LLC as the owner, but the reviewed terms did not provide sufficiently clear permission for republishing listings in a youth service. Formal permission, attribution wording, takedown contact and any rate/automation conditions remain unconfirmed.

References: [Workopia repository](https://github.com/workopia/UK-Graduate-Jobs), [Workopia README](https://raw.githubusercontent.com/workopia/UK-Graduate-Jobs/main/README.md), [Workopia terms](https://workopia.io/terms).

## Opportunity catalogue review

The live grouped review returned 685 draft records, 244 pending-review records, 167 closed records and 5 published records. The published records had explicit age ranges, Warwickshire districts and deadlines, but the reviewed result had null `canonical_url`, `external_application_url` and `next_review_at` values. The bounded duplicate checks found no duplicate canonical URLs and no duplicate published titles, but those checks do not replace opening and verifying every official application link.

The five published records and source records still require manual review for the official application URL, current eligibility, deadline or rolling status, Warwickshire relevance or remote eligibility, attribution and permitted-use evidence, next review date and takedown route. The catalogue should not be treated as pilot-ready until this review is complete.

## Decision

The implementation commit is deployed and the production migration/health evidence is complete. The catalogue remains permission-pending and data-quality constrained. A youth pilot remains gated on source permission, manual opportunity review, safeguarding/privacy approval, incident response, retention and accessibility evidence.
