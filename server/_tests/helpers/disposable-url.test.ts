import { expect, it } from "vitest";
import { disposableUrl } from "./disposable-url";

it("rejects remote, ambient or redirected integration targets before connecting", () => {
  const local = "postgresql://postgres@127.0.0.1:5433/empower18_test";
  for (const value of [
    undefined,
    local.replace("127.0.0.1", "db.example"),
    local.replace("empower18_test", "postgres"),
    local + "?host=db.example",
  ]) {
    expect(() => disposableUrl(value)).toThrow();
  }
  expect(disposableUrl(local)).toBe(local);
});
