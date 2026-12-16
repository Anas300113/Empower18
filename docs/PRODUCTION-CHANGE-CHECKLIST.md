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

## Takedown and onboarding migration checks

Review `0028_durable_listing_takedown_suppression` and `0029_widen_student_age_band` separately. Both preserve existing column values. The second allows the existing 17-character answer `Prefer not to say`. No form values or export keys change.

1. Before any hosted change, record the named owner’s approval, project, change window, current migration history, backup identifier and restore procedure. Verify the target against the production change record. A ready preview provides build evidence only.
2. Check the current columns with the query below. Compare both migration histories with the actual definitions. Stop on partial migration or conflicting definitions. Do not replay the entire Drizzle journal on a project managed through Supabase migrations.
3. On a disposable database, verify migration order, preserve an existing age and a null age, and run `pnpm verify`. Confirm the default answer persists through account export. Confirm feed suppression, manual closure and pause remain distinct.
4. During an approved window, have the authorised operator apply only the reviewed outstanding SQL files, in order, using the project's migration workflow. Monitor lock waits. Check the definitions again after each change and record the resulting migration versions.
5. Expect two nullable takedown fields (`timestamp with time zone` and `text`) and a nullable `character varying(32)` age field. Verify the catalogue and an authorised account through the deployed app. Keep real listings and student records out of test fixtures.

```sql
SELECT table_name, column_name, data_type, character_maximum_length, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND ((table_name = 'student_profiles' AND column_name = 'age_band')
    OR (table_name = 'opportunities' AND column_name IN
       ('takedown_suppressed_at', 'takedown_suppression_reason')))
ORDER BY table_name, column_name;
```

If the rollout fails, pause further changes and check which transactions committed. Prefer a reviewed forward fix. A code rollback can retain the widened column and nullable fields. Do not truncate an existing answer or drop recorded takedowns to reverse the schema.
