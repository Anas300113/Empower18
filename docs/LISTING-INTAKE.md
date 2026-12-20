# Listing intake

## Owner rollout

1. Review the stacked changes through migration 0032. Confirm the database target, backup and recovery procedure. Apply `drizzle/migrations/0033_listing_submissions.sql` through the existing ordered migration process **before** releasing the server. The publication and connector paths query this table even when the employer form is disabled. No sources, jobs or listings are created by the migration.
2. Confirm the trusted server can write the queue. Authenticated clients have SELECT only, restricted to administrators by RLS. Never grant direct insert or update access to browsers.
3. Register the intended hostname with Cloudflare Turnstile. Set server environment variables `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` and `TURNSTILE_HOSTNAME` (one exact hostname without scheme, port or path). Keep the secret server-side. Only the site key reaches the form. Missing settings close public submissions. Admin review and CSV import remain available.
4. On Express, only the configured `/submit-opportunity` document adds `https://challenges.cloudflare.com` to script-src and frame-src. The frame directive retains self. No additional connect-src or wildcard is required. If a hosting layer supplies CSP independently, check the same route there. Use a full-page link so the browser gets the correct policy.
5. Check the configured widget on an isolated staging hostname. Confirm a valid challenge queues exactly one submission, a reused challenge fails and a signed-out visitor cannot read the queue. Never use real employer or student information for this check.

The form requires permission and a business email. The server checks the token with [Cloudflare Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), including the hostname and action `listing_intake`. The per-process limit is five attempts per client key per minute. Confirm that the hosting adapter supplies a trusted client address. Multiple instances do not share counters.

## Review

Open **Admin → Listing intake**. The queue shows up to 100 oldest pending submissions and verified listings awaiting publication. Treat text and links as untrusted. Contact the employer independently, check the original listing and application destination, confirm UK location, ages, deadline and permission. Keep business contact details out of the description and evidence. Record a rejection reason if verification fails.

Choose an existing active, healthy source with a rights holder, permission reference, grant date, written republishing evidence and both domain lists. Workopia is excluded from this workflow. Check the original URL against listing domains and the application URL against recruitment provider domains. Record evidence (20–2,000 characters), a future UTC review time and the explicit confirmation.

**Verify listing** creates an unpublished opportunity in pending review. Import does the same for each partner row. Both actions write verification history and audit entries. A connector cannot refresh or auto-publish a matching intake record. **Publish listing** is a separate confirmation using the existing admin publication gate. Recheck the current admin record before confirming, especially after edits. Publication revalidates source permission, approved domains and suppression.

## Partner files

Use UTF-8 comma-separated text, up to 256 KiB and 1–50 records. Quote fields containing commas, quotes or line breaks. Use this exact header in order.

```csv
reference,employer,title,description,type,location,minAge,maxAge,deadline,canonicalUrl,applicationUrl
```

- Use a stable partner reference of up to 120 characters beginning with a letter or digit. Subsequent characters may also include dots, underscores, colons and hyphens.
- Allowed types are `apprenticeship`, `internship`, `traineeship`, `part_time`, `full_time`, `volunteering` and `work_experience`.
- Use ordered whole ages from 13 to 100 that overlap 16–18, a future UTC deadline ending in Z and HTTPS links without credentials or fragments.
- Select the file and confirm permission for every row. Run the dry run, inspect each parsed record and confirm the import. The preview writes no records. The server checks the file, reviewer, review details and source timestamp again and repeats the gates in a single transaction. A failed row, duplicate reference for this source or existing canonical URL aborts the batch. Correct the file and preview again.

## Verification and recovery

Use `pnpm verify` with the repository's disposable database harness. Browser tests mock the challenge or exercise the disabled state. Database tests use local fixtures. These checks do not validate live Cloudflare credentials or hosting policies.

To stop public intake, remove the Turnstile configuration through the hosting environment and restart the affected instances. To roll back the entire feature, restore the prior application release and retain the additive table and audit records. Review contact retention and deletion procedures with the data owner before collecting live submissions.
