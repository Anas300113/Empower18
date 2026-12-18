import { afterEach, expect, it, vi } from "vitest";
import { pageResponse } from "./pageResponse";
import * as catalogue from "../db/opportunities";

afterEach(() => vi.restoreAllMocks());

it("checks publication only for well-formed detail URLs", async () => {
  const lookup = vi
    .spyOn(catalogue, "getPublishedOpportunity")
    .mockResolvedValue(null);
  const id = "00000000-0000-4000-8000-000000000000";
  for (const path of [
    "/app/opening/invalid",
    "/app/opening/" + id + "/extra",
    "/app/home/unexpected",
  ]) {
    expect((await pageResponse(path)).status).toBe(404);
  }
  expect(lookup).not.toHaveBeenCalled();
  expect((await pageResponse("/app/opening/" + id + "/")).status).toBe(404);
  expect(lookup).toHaveBeenCalledWith(id);
});

it("reports a failed lookup as temporary unavailability", async () => {
  vi.spyOn(catalogue, "getPublishedOpportunity").mockRejectedValue(
    new Error("unavailable")
  );
  expect(
    (await pageResponse("/app/opening/00000000-0000-4000-8000-000000000000"))
      .status
  ).toBe(503);
});
