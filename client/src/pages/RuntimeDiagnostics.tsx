import { trpc } from "@/lib/trpc";
import { Link } from "wouter";

export function RuntimeDiagnostics() {
  const diagnostics = trpc.admin.runtimeDiagnostics.useQuery();
  return (
    <main className="container-wide platform-main">
      <p>
        <Link href="/admin">← Admin controls</Link>
      </p>
      <h1>Runtime diagnostics</h1>
      <p>
        Read-only configuration check. Secrets, endpoint URLs, and raw sync
        errors are intentionally not shown.
      </p>
      {diagnostics.isLoading ? <p>Loading diagnostics…</p> : null}
      {diagnostics.isError ? (
        <p role="alert">
          Diagnostics could not be loaded. Check administrator access and try
          again.
        </p>
      ) : null}
      {diagnostics.data ? (
        <>
          <section aria-labelledby="target-heading">
            <h2 id="target-heading">Supabase target</h2>
            <p>
              Project ref:{" "}
              <strong>
                {diagnostics.data.projectRef ??
                  "Not configured or unrecognised"}
              </strong>
            </p>
          </section>
          <section aria-labelledby="sources-heading">
            <h2 id="sources-heading">Opportunity sources</h2>
            {diagnostics.data.sources.length === 0 ? (
              <p>No sources are configured.</p>
            ) : (
              <ul>
                {diagnostics.data.sources.map(source => (
                  <li key={source.id}>
                    <strong>{source.name}</strong> —{" "}
                    {source.isActive ? "active" : "inactive"}
                    {source.latestSync ? (
                      <p>
                        Latest sync: {source.latestSync.status}; started{" "}
                        {source.latestSync.startedAt ?? "time unavailable"};
                        completed{" "}
                        {source.latestSync.completedAt ?? "not completed"}.
                        Fetched {source.latestSync.fetchedCount}, inserted{" "}
                        {source.latestSync.insertedCount}, updated{" "}
                        {source.latestSync.updatedCount}, skipped{" "}
                        {source.latestSync.skippedCount}, closed{" "}
                        {source.latestSync.closedCount}, errors counted{" "}
                        {source.latestSync.errorCount}.
                      </p>
                    ) : (
                      <p>No sync run recorded.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}
