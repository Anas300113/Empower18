import { expect, it } from "vitest";
import { statementProgress, statementSchema } from "./ucas";

const draft = {
  title: "My first choice",
  motivation: "A".repeat(350),
  studies: "B".repeat(350),
  experience: "C".repeat(3300),
};

it("counts spaces and newlines, excluding the name and question prompts", () => {
  const statement = { ...draft, motivation: "🎓".repeat(348) + " \n" };
  expect(statementProgress(statement)).toEqual({
    counts: [350, 350, 3300],
    total: 4000,
    ready: true,
  });
});

it("preserves over-limit writing for revision while blocking export", () => {
  const statement = { ...draft, studies: draft.studies + " " };
  expect(statementSchema.parse(statement)).toEqual(statement);
  expect(statementProgress(statement)).toMatchObject({
    total: 4001,
    ready: false,
  });
});

it("allows incomplete drafts without marking them ready", () => {
  for (const studies of ["", "x".repeat(349), " ".repeat(350)]) {
    expect(
      statementProgress(statementSchema.parse({ ...draft, studies })).ready
    ).toBe(false);
  }
});
