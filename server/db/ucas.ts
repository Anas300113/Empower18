import { and, asc, eq, sql } from "drizzle-orm";
import { ucasDrafts } from "../../drizzle/schema";
import { draftLimit, type Statement } from "../../shared/ucas";
import { getDb } from "./index";

async function database() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db;
}

export async function listDrafts(userId: string) {
  const db = await database();
  return db
    .select()
    .from(ucasDrafts)
    .where(eq(ucasDrafts.userId, userId))
    .orderBy(asc(ucasDrafts.slot));
}

export async function createDraft(userId: string, title: string) {
  const db = await database();
  // The unique owner/slot pair arbitrates concurrent creates across tabs.
  for (let slot = 1; slot <= draftLimit; slot++) {
    const [row] = await db
      .insert(ucasDrafts)
      .values({ userId, slot, title })
      .onConflictDoNothing({ target: [ucasDrafts.userId, ucasDrafts.slot] })
      .returning();
    if (row) return row;
  }
  return null;
}

function currentDraft(userId: string, id: string, revision: number) {
  return and(
    eq(ucasDrafts.userId, userId),
    eq(ucasDrafts.id, id),
    eq(ucasDrafts.revision, revision)
  );
}

export async function saveDraft(
  userId: string,
  id: string,
  revision: number,
  content: Statement
) {
  const db = await database();
  const [row] = await db
    .update(ucasDrafts)
    .set({
      ...content,
      revision: sql`${ucasDrafts.revision} + 1`,
      updatedAt: new Date(),
    })
    .where(currentDraft(userId, id, revision))
    .returning();
  return row ?? null;
}

export async function deleteDraft(
  userId: string,
  id: string,
  revision: number
) {
  const db = await database();
  const [row] = await db
    .delete(ucasDrafts)
    .where(currentDraft(userId, id, revision))
    .returning({ id: ucasDrafts.id });
  return row ?? null;
}
