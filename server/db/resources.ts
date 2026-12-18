import { and, desc, eq } from "drizzle-orm";
import {
  curatedResources,
  pathwayPlans,
  type InsertCuratedResource,
  type InsertPathwayPlan,
} from "../../drizzle/schema";
import { getDb } from "./index";

export async function listPublishedResources(
  kind: "career" | "learning" | "support"
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select({
      id: curatedResources.id,
      kind: curatedResources.kind,
      title: curatedResources.title,
      summary: curatedResources.summary,
      organisation: curatedResources.organisation,
      officialUrl: curatedResources.officialUrl,
      sourceUrl: curatedResources.sourceUrl,
      eligibility: curatedResources.eligibility,
      location: curatedResources.location,
      route: curatedResources.route,
      tags: curatedResources.tags,
      reviewedAt: curatedResources.reviewedAt,
    })
    .from(curatedResources)
    .where(
      and(
        eq(curatedResources.kind, kind),
        eq(curatedResources.isPublished, true)
      )
    )
    .orderBy(desc(curatedResources.updatedAt));
}

export async function listAllResources() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select()
    .from(curatedResources)
    .orderBy(desc(curatedResources.updatedAt));
}

export async function createResource(values: InsertCuratedResource) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [row] = await db.insert(curatedResources).values(values).returning();
  return row;
}

export async function updateResource(
  id: string,
  values: Partial<InsertCuratedResource>
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [row] = await db
    .update(curatedResources)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(curatedResources.id, id))
    .returning();
  return row ?? null;
}

export async function listPathwayPlans(userId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select()
    .from(pathwayPlans)
    .where(eq(pathwayPlans.userId, userId))
    .orderBy(desc(pathwayPlans.updatedAt));
}

export async function upsertPathwayPlan(
  userId: string,
  values: Omit<InsertPathwayPlan, "userId"> & { id?: string }
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (values.id) {
    const [row] = await db
      .update(pathwayPlans)
      .set({ ...values, updatedAt: new Date() })
      .where(
        and(eq(pathwayPlans.id, values.id), eq(pathwayPlans.userId, userId))
      )
      .returning();
    return row ?? null;
  }
  const [row] = await db
    .insert(pathwayPlans)
    .values({ ...values, userId })
    .returning();
  return row;
}
