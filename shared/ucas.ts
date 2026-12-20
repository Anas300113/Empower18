import { z } from "zod";

export const questionKeys = ["motivation", "studies", "experience"] as const;
export const minimumAnswer = 350;
export const statementLimit = 4000;
export const draftLimit = 3;
export const draftTitle = z.string().trim().min(1).max(80);
const answer = z
  .string()
  .max(12000)
  .refine(text => !text.includes("\0"));

export const statementSchema = z.object({
  title: draftTitle,
  motivation: answer,
  studies: answer,
  experience: answer,
});
export type Statement = z.infer<typeof statementSchema>;

export function statementProgress(statement: Statement) {
  const counts = questionKeys.map(key => Array.from(statement[key]).length);
  const total = counts.reduce((sum, count) => sum + count, 0);
  return {
    counts,
    total,
    ready:
      total <= statementLimit &&
      questionKeys.every(
        (key, index) =>
          counts[index] >= minimumAnswer && statement[key].trim().length > 0
      ),
  };
}
