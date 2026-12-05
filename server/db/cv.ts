import { and, desc, eq } from "drizzle-orm";
import { cvDocuments, type CvDocument } from "../../drizzle/schema";
import type { CvDocumentInput } from "@shared/cv";
import { getDb } from "./index";

export async function listCvDocuments(userId: string) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({
      id: cvDocuments.id,
      title: cvDocuments.title,
      template: cvDocuments.template,
      createdAt: cvDocuments.createdAt,
      updatedAt: cvDocuments.updatedAt,
    })
    .from(cvDocuments)
    .where(eq(cvDocuments.userId, userId))
    .orderBy(desc(cvDocuments.updatedAt));
}

export async function getCvDocument(
  userId: string,
  id: string
): Promise<CvDocument | null> {
  const db = await getDb();
  if (!db) return null;

  const [document] = await db
    .select()
    .from(cvDocuments)
    .where(and(eq(cvDocuments.userId, userId), eq(cvDocuments.id, id)))
    .limit(1);

  return document ?? null;
}

export async function createCvDocument(
  userId: string,
  input: CvDocumentInput
): Promise<CvDocument> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const [document] = await db
    .insert(cvDocuments)
    .values({
      userId,
      title: input.title,
      template: input.template,
      content: input.content,
    })
    .returning();

  return document;
}

export async function updateCvDocument(
  userId: string,
  id: string,
  input: CvDocumentInput
): Promise<CvDocument> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const [document] = await db
    .update(cvDocuments)
    .set({
      title: input.title,
      template: input.template,
      content: input.content,
      updatedAt: new Date(),
    })
    .where(and(eq(cvDocuments.userId, userId), eq(cvDocuments.id, id)))
    .returning();

  if (!document) throw new Error("CV document not found");
  return document;
}

export async function deleteCvDocument(userId: string, id: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const deleted = await db
    .delete(cvDocuments)
    .where(and(eq(cvDocuments.userId, userId), eq(cvDocuments.id, id)))
    .returning({ id: cvDocuments.id });

  if (deleted.length === 0) throw new Error("CV document not found");
  return { success: true as const };
}
