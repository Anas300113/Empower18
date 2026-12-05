import { and, desc, eq } from "drizzle-orm";
import {
  mentoringRequests,
  type InsertMentoringRequest,
} from "../../drizzle/schema";
import { getDb } from "./index";

export async function listMentoringRequests(userId?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select()
    .from(mentoringRequests)
    .where(userId ? eq(mentoringRequests.userId, userId) : undefined)
    .orderBy(desc(mentoringRequests.createdAt))
    .limit(200);
}

export async function createMentoringRequest(
  userId: string,
  values: Omit<InsertMentoringRequest, "userId" | "status">
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [row] = await db
    .insert(mentoringRequests)
    .values({ ...values, userId, status: "pending" })
    .returning();
  return row;
}

export async function reviewMentoringRequest(
  actorUserId: string,
  id: string,
  status: "approved" | "declined",
  reason: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [row] = await db
    .update(mentoringRequests)
    .set({
      status,
      reviewReason: reason,
      reviewedBy: actorUserId,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(eq(mentoringRequests.id, id), eq(mentoringRequests.status, "pending"))
    )
    .returning();
  return row ?? null;
}
