export type DiagnosticSource = {
  id: string;
  name: string;
  isActive: boolean;
};

export type DiagnosticSyncRun = {
  sourceId: string | null;
  status: string;
  startedAt: Date | string;
  completedAt: Date | string | null;
  fetchedCount: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  closedCount: number;
  errorCount: number;
};

function getProjectRef(
  explicitRef: string | undefined,
  supabaseUrl: string | undefined
) {
  const candidate =
    explicitRef?.trim() ||
    (() => {
      if (!supabaseUrl) return "";
      try {
        const hostname = new URL(supabaseUrl).hostname.toLowerCase();
        if (!hostname.endsWith(".supabase.co")) return "";
        return hostname.slice(0, -".supabase.co".length);
      } catch {
        return "";
      }
    })();
  return /^[a-z0-9]{5,30}$/.test(candidate) ? candidate : null;
}

function safeDate(value: Date | string | null): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function buildRuntimeDiagnostics(
  config: { projectRef?: string; supabaseUrl?: string },
  sources: DiagnosticSource[],
  runs: DiagnosticSyncRun[]
) {
  const latestBySource = new Map<string, DiagnosticSyncRun>();
  for (const run of runs) {
    if (!run.sourceId || latestBySource.has(run.sourceId)) continue;
    latestBySource.set(run.sourceId, run);
  }

  return {
    projectRef: getProjectRef(config.projectRef, config.supabaseUrl),
    sources: sources.map(source => {
      const run = latestBySource.get(source.id);
      return {
        id: source.id,
        name: source.name,
        isActive: source.isActive,
        latestSync: run
          ? {
              status: run.status,
              startedAt: safeDate(run.startedAt),
              completedAt: safeDate(run.completedAt),
              fetchedCount: run.fetchedCount,
              insertedCount: run.insertedCount,
              updatedCount: run.updatedCount,
              skippedCount: run.skippedCount,
              closedCount: run.closedCount,
              errorCount: run.errorCount,
            }
          : null,
      };
    }),
  };
}
