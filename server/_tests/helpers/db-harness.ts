import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { disposableUrl } from "./disposable-url";

export type DisposableDb = {
  sql: postgres.Sql;
  databaseUrl: string;
  drop: () => Promise<void>;
};

export function getTestDatabaseUrl(): string {
  return disposableUrl(process.env.TEST_DATABASE_URL);
}

/** Create a fresh database and return a connected client + drop function. */
export async function createDisposableDatabase(): Promise<DisposableDb> {
  const url = getTestDatabaseUrl();
  if (!url) {
    throw new Error("TEST_DATABASE_URL is not set");
  }

  const admin = postgres(url, { max: 1, connect_timeout: 5 });
  const databaseName = `empower18_qa_${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  try {
    await admin.unsafe(`CREATE DATABASE ${databaseName}`);
  } finally {
    await admin.end();
  }

  const databaseUrl = url.replace(/\/[^/]+$/, `/${databaseName}`);
  const sql = postgres(databaseUrl, { max: 5, connect_timeout: 10 });

  return {
    sql,
    databaseUrl,
    drop: async () => {
      try {
        await sql.end({ timeout: 5 });
      } catch {
        /* ignore */
      }
      const killer = postgres(url, { max: 1, connect_timeout: 5 });
      try {
        await killer.unsafe(
          `DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`
        );
      } finally {
        await killer.end();
      }
    },
  };
}

export async function applyAllMigrations(sql: postgres.Sql): Promise<void> {
  await migrate(drizzle(sql), {
    migrationsFolder: path.resolve(
      import.meta.dirname,
      "../../../drizzle/migrations"
    ),
  });
}
