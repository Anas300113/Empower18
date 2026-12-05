
## 12. P0 follow-up implementation: safe automatic publication and catalogue population

A follow-up P0 pass added a no-per-record-click publication path without creating a blind “looks legitimate” publisher. The source registry now has explicit `auto_publish_enabled`, `republishing_permission_evidence` and review-window fields. The ingestion pipeline only auto-publishes when written republishing permission evidence exists and deterministic checks pass for source health, title/description, canonical URL, external application URL, Warwickshire or remote relevance, explicit age range, future deadline/expiry and classification state. Automatic records receive a review date, machine-generated evidence, an `auto_published_at` marker and a verification-history event. Material changes, source changes, pauses and closures clear the marker.

No existing source was enabled by the migration. Workopia was verified after the migration and remains `auto_publish_enabled = false` with no permission evidence. This prevents the requested automation from turning unconfirmed third-party reuse into an unauthorised republishing pipeline. The complete contract is documented in [AUTOMATIC-PUBLICATION-POLICY.md](./AUTOMATIC-PUBLICATION-POLICY.md).

The empty curated resource table was populated in production with eight official guidance resources: three career resources, three learning resources and two support resources. They cover National Careers Service career advice and courses, GOV.UK apprenticeships, Apprenticeships.gov.uk application guidance and helpdesk information, and UCAS route comparison and student finance. Each seed retains its official URL, source URL, eligibility note, publication state and review due date. Production verification returned three career, three learning and two support rows.

The mentoring RLS policy was hardened in production. Students now have separate SELECT and constrained INSERT policies, while review and all other mutations remain under the administrator policy. Production policy inspection returned only `mentoring_requests_owner_select_policy`, `mentoring_requests_owner_insert_policy` and `mentoring_requests_admin_policy`; there is no student owner `FOR ALL` policy. A new loopback-only disposable PostgreSQL test suite covers CV, pathway, curated-resource and mentoring isolation, including a student self-approval attempt. It is present and will execute when `TEST_DATABASE_URL` points to a disposable loopback database; it was skipped in this environment because that variable remains unset.

The new migrations are `0018_safe_automatic_publication.sql`, `0019_harden_mentoring_rls.sql` and `0020_seed_official_curated_resources.sql`. All three were applied successfully to production and appear in Supabase migration history.

## 13. Follow-up audit: no-admin per-record publication

The automatic publication path was audited from connector output through the public catalogue query. Eligible records now publish without an administrator actor when the configured source has written republication permission and the deterministic legitimacy gates pass: healthy active source, complete content, canonical and application URLs, explicit age range, Warwickshire or remote relevance, future deadline/expiry and no classification review. The unit suite covers both the eligible and rejected paths.

Two data-state gaps were closed in the working tree:

- `0021_reconcile_legacy_publication.sql` removes public state from legacy rows that fail the canonical URL, application URL, verification or review-date requirements.
- `0022_block_unauthorised_workopia_republishing.sql` disables Workopia sync, marks it manual-only and closes its open records while preserving audit traceability.

The disposable PostgreSQL suite was run locally with all 23 migrations applied: 14 core and toolkit isolation tests passed, including the student self-approval denial and administrator review path. Migrations `0021` and `0022` were then applied to the authorised Supabase project. Follow-up production verification found zero invalid public rows, eight curated resources (3 career, 3 learning, 2 support), and Workopia disabled with all 1,159 linked records closed and retained for traceability.
