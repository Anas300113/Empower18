import { expect, it, vi } from "vitest";
import { makeContext } from "./_tests/helpers/context";
import { STUDENT_A, STUDENT_B } from "./_tests/helpers/fixtures";
import { profileRouter } from "./routers/profile";
import * as store from "./db/display-preferences";

vi.mock("./db/display-preferences", () => ({
  getDisplayPreferences: vi.fn(),
  importDisplayPreferences: vi.fn(),
  updateDisplayPreference: vi.fn(),
}));

it("rejects guest reads, imports and edits", async () => {
  const guest = profileRouter.createCaller(makeContext(null));
  await expect(guest.displayPreferences()).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
  await expect(
    guest.importDisplayPreferences({ calmMode: true, largeText: false })
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  await expect(
    guest.updateDisplayPreference({ key: "largeText", value: true })
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
});

it("scopes each operation to the authenticated account", async () => {
  const caller = profileRouter.createCaller(makeContext(STUDENT_A));
  const settings = { calmMode: false, largeText: true };
  await caller.displayPreferences();
  await caller.importDisplayPreferences(settings);
  await caller.updateDisplayPreference({ key: "calmMode", value: true });
  expect(store.getDisplayPreferences).toHaveBeenCalledWith(STUDENT_A.id);
  expect(store.importDisplayPreferences).toHaveBeenCalledWith(
    STUDENT_A.id,
    settings
  );
  expect(store.updateDisplayPreference).toHaveBeenCalledWith(
    STUDENT_A.id,
    "calmMode",
    true
  );
});

it("refuses forged ownership and invalid settings at the RPC boundary", async () => {
  const caller = profileRouter.createCaller(makeContext(STUDENT_A));
  const forged = { userId: STUDENT_B.id, calmMode: true, largeText: false };
  await expect(caller.importDisplayPreferences(forged)).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
  const invalid = JSON.parse('{"key":"calmMode","value":"false"}');
  await expect(caller.updateDisplayPreference(invalid)).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
});
