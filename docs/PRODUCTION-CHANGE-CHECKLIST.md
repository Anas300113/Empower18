# Empower18 production change checklist

Do not use this checklist as approval. A named owner must approve each change in the responsible organisation's normal change process.

## Before change

- [ ] Review commit and generated diff.
- [ ] Confirm backup/restore evidence for Supabase project `nasefnbffsdxzjplzfmh`.
- [ ] Apply `0016_cv_documents` and `0017_content_pathways_mentoring` to a disposable database first.
- [ ] Run two-user RLS tests with `TEST_DATABASE_URL`.
- [ ] Verify Vercel environment variables for Supabase URL, public key and server database URL without exposing values.
- [ ] Create and review a Vercel preview deployment from the approved commit.

## Change window

- [ ] Apply migrations in journal order.
- [ ] Verify `cv_documents`, `curated_resources`, `pathway_plans` and `mentoring_requests` exist with RLS enabled.
- [ ] Verify public resource reads, student-owner isolation and admin-only content/review operations.
- [ ] Confirm no production opportunity rows were rewritten.
- [ ] Confirm the opportunity catalogue remains unpublished until URL, permission and review gates pass.

## After change

- [ ] Run authenticated smoke checks on CV save, pathway save, notifications and mentoring request submission.
- [ ] Test rollback or documented forward-fix path.
- [ ] Record deployment ID, migration timestamps, operator, result and follow-up issues.
- [ ] Keep the pilot blocked until safeguarding, privacy and source-permission sign-off is attached.
