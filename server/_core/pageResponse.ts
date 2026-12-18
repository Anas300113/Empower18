import { z } from "zod";
import { isKnownPage, publicPage } from "../../shared/pages";
import { getPublishedOpportunity } from "../db/opportunities";

export async function pageResponse(pathname: string) {
  const path = pathname.replace(/\/$/, "") || "/";
  const file = publicPage(path)?.file ?? "shell.html";
  const detail = /^\/app\/opening\/([^/]+)$/.exec(path);
  if (!detail) return { file, status: isKnownPage(path) ? 200 : 404 };
  const id = z.string().uuid().safeParse(detail[1]);
  if (!id.success) return { file, status: 404 };
  try {
    const row = await getPublishedOpportunity(id.data);
    return { file, status: row ? 200 : 404 };
  } catch (error) {
    console.error(
      "Opportunity status lookup failed",
      error instanceof Error ? error.name : "UnknownError"
    );
    return { file, status: 503 };
  }
}
