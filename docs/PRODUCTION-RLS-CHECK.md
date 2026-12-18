# Production RLS comparison

The deployment owner runs this check before pilot approval and after changes to access policies. The comparison covers ordinary and partitioned tables in `public`, including tables with no policies. It compares RLS enabled and forced flags and each policy's name, command, permissive or restrictive mode, roles, USING and WITH CHECK.

## 1. Prepare the reference locally

- [ ] Record the deployed Git commit and its passing CI run. Check out that commit for the reference. Use the same version of [the snapshot query](../scripts/rls-snapshot.sql) for both exports.
- [ ] In a clean local test environment, follow [the disposable PostgreSQL setup](testing-and-scheduling.md). Use PostgreSQL 16 and a fresh loopback `empower18_test` database. Set only local database URLs for this step. Run `pnpm verify` so the same bootstrap, migrations, grants and isolation tests as CI pass. Stop if they fail or the database contains unrelated schema changes.
- [ ] Install the PostgreSQL client if needed. Create a private working directory outside Git. Set `$audit` to its absolute path in PowerShell. Use new filenames for every run.
- [ ] From the repo root, export the local reference. The command assumes the test setup's local port 5433. Adjust the port to match your disposable service.

```powershell
psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5433 -U postgres -d empower18_test -f scripts/rls-snapshot.sql -o "$audit/reference.json"
if ($LASTEXITCODE) { throw "Local export failed" }
```

## 2. Export the production metadata yourself

- [ ] Use a separate operator shell. Confirm the project, database, TLS configuration and an approved read-only role with visibility into the full public catalogue. Keep credentials in your approved PostgreSQL client configuration. Never paste them into chat, command arguments or Git.
- [ ] Review the SQL. It opens a read-only transaction, sets a transaction-local search path and reads PostgreSQL catalogues only. It exports names, flags and SHA-256 fingerprints of policy expressions. It never reads application rows.
- [ ] Set `$audit` to the same private directory and `$service` to your existing production PostgreSQL service name. Run only this export against the hosted database. Do not run migrations, bootstrap, grants, application tests or source syncs there.

```powershell
psql -X -qAt -v ON_ERROR_STOP=1 -d "service=$service" -f scripts/rls-snapshot.sql -o "$audit/observed.json"
if ($LASTEXITCODE) { throw "Hosted export failed" }
```

- [ ] Reject partial or failed exports. Keep both files private. Close the operator shell before comparing.

## 3. Compare offline

From the local checkout, run the file-only comparator. It needs no database connection.

```powershell
pnpm exec tsx scripts/compare-rls.ts "$audit/reference.json" "$audit/observed.json"
$LASTEXITCODE
```

| Exit | Meaning | Action |
|---|---|---|
| 0 | Matching metadata | Review both disabled lists and the checks below. |
| 1 | Missing, extra or changed objects | Hold approval. Review each difference against the migrations. |
| 2 | Unreadable, duplicate-path or malformed input | Check the selected files and repeat both exports. |

- [ ] Confirm the files came from the intended, distinct environments. The comparator cannot establish provenance. Review additional tables, including extension-owned tables, before classifying a difference. Never automatically copy policies from one database to another.
- [ ] Review every disabled table even when the snapshots match. At `9c23b9e`, a local PostgreSQL 16 reference contained 23 public tables and 29 policies. **RLS was disabled on `public.users`**. Confirm its purpose, grants and exposure with the owner. Keep this gate open until reviewed.
- [ ] For fingerprint differences, inspect the corresponding expressions privately in `pg_policies`. Different PostgreSQL versions can render equivalent expressions differently. Verify the actual predicates and role memberships before approving any remediation.
- [ ] Review [Supabase Security Advisor](https://supabase.com/docs/guides/database/database-advisors) and [RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security). Separately review grants, bypass roles, functions, views, other exposed schemas and authenticated two-user isolation in a controlled test environment. Matching policy definitions alone cannot demonstrate effective access.
- [ ] Record UTC time, reviewer, commit, CI run, server versions, counts, disabled tables, findings, owners and decision in the restricted release record. Retain or securely dispose of snapshots under the approved retention policy. Never commit the exports.
