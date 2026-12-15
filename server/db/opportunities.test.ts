import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  update: vi.fn(),
}));

vi.mock("./index", () => ({ getDb: mocks.getDb }));

import { activateSource, updateSource } from "./opportunities";

describe("source persistence activation guards", () => {
  it("does not activate an Ashby source without a non-empty boardName", async () => {
    const source = {
      id: "00000000-0000-4000-8000-000000000001",
      connectorId: "ashby",
      connectorConfig: { boardName: " " },
      manualOnly: false,
    };
    const limit = vi.fn().mockResolvedValue([source]);
    const where = vi.fn().mockReturnValue({ limit });
    const from = vi.fn().mockReturnValue({ where });
    const select = vi.fn().mockReturnValue({ from });
    const tx = { select, update: mocks.update };
    mocks.getDb.mockResolvedValue({
      transaction: (callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
    });

    await expect(activateSource("admin-id", source.id)).rejects.toThrow(
      "ashby source requires a non-empty connectorConfig.boardName"
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("repairs legacy Workopia invariants in the DB helper during deactivation", async () => {
    const before = {
      id: "00000000-0000-4000-8000-000000000002",
      type: "api",
      connectorId: "workopia",
      manualOnly: false,
      isActive: true,
      connectorConfig: null,
    };
    const updated = { ...before, manualOnly: true, isActive: false };
    const limit = vi.fn().mockResolvedValue([before]);
    const whereSelect = vi.fn().mockReturnValue({ limit });
    const from = vi.fn().mockReturnValue({ where: whereSelect });
    const select = vi.fn().mockReturnValue({ from });
    let updateNumber = 0;
    const updatePayloads: unknown[] = [];
    const update = vi.fn(() => {
      updateNumber += 1;
      return {
        set: vi.fn((values: unknown) => {
          updatePayloads.push(values);
          return {
            where: vi.fn(() => ({
              returning: vi
                .fn()
                .mockResolvedValue(updateNumber === 1 ? [updated] : []),
            })),
          };
        }),
      };
    });
    const insert = vi.fn(() => ({
      values: vi.fn().mockResolvedValue(undefined),
    }));
    const tx = { select, update, insert };
    mocks.getDb.mockResolvedValue({
      transaction: (callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
    });

    await expect(
      updateSource("admin-id", before.id, { isActive: false })
    ).resolves.toMatchObject({ manualOnly: true, isActive: false });
    expect(update).toHaveBeenCalledTimes(3);
    expect(updatePayloads[0]).toMatchObject({
      manualOnly: true,
      isActive: false,
    });
  });
});
