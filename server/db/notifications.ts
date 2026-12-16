import { and, desc, eq } from "drizzle-orm";
import { notifications, notificationPreferences } from "../../drizzle/schema";
import { getDb } from "./index";

export async function listNotifications(userId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(100);
}

export async function markNotificationRead(userId: string, id: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [row] = await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date(), updatedAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
    .returning();
  return row ?? null;
}

export async function getNotificationPreferences(userId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId))
    .limit(1);
  const [preferences] = await existing;
  if (preferences) return preferences;
  const [created] = await db
    .insert(notificationPreferences)
    .values({ userId })
    .onConflictDoNothing({ target: notificationPreferences.userId })
    .returning();
  if (created) return created;
  // A competing insert committed after our first read.
  const [concurrent] = await existing;
  if (!concurrent) throw new Error("Notification preferences unavailable");
  return concurrent;
}

export async function updateNotificationPreferences(
  userId: string,
  values: Partial<typeof notificationPreferences.$inferInsert>
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await getNotificationPreferences(userId);
  const [row] = await db
    .update(notificationPreferences)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(notificationPreferences.userId, userId))
    .returning();
  return row;
}
