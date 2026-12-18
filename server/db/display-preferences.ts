import { eq } from "drizzle-orm";
import { displayPreferences } from "../../drizzle/schema";
import { getDb } from "./index";

const fields = {
  calmMode: displayPreferences.calmMode,
  largeText: displayPreferences.largeText,
};
type Settings = Pick<
  typeof displayPreferences.$inferSelect,
  keyof typeof fields
>;

export async function getDisplayPreferences(userId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [row] = await db
    .select(fields)
    .from(displayPreferences)
    .where(eq(displayPreferences.userId, userId));
  return row ?? null;
}

export async function importDisplayPreferences(
  userId: string,
  settings: Settings
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  // Another device may save a choice while this browser is signing in.
  const [created] = await db
    .insert(displayPreferences)
    .values({ userId, ...settings })
    .onConflictDoNothing({ target: displayPreferences.userId })
    .returning(fields);
  const persisted = created ?? (await getDisplayPreferences(userId));
  if (!persisted) throw new Error("Could not confirm display preferences");
  return persisted;
}

export async function updateDisplayPreference(
  userId: string,
  key: keyof Settings,
  value: boolean
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const patch = { [key]: value };
  const [updated] = await db
    .insert(displayPreferences)
    .values({ userId, ...patch })
    .onConflictDoUpdate({ target: displayPreferences.userId, set: patch })
    .returning(fields);
  if (!updated) throw new Error("Could not save display preferences");
  return updated;
}
