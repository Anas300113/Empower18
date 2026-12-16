import * as React from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { signOut } from "@/_core/auth";
import { AuthProvider, useAuth } from "./useAuth";

vi.mock("@/_core/auth", () => ({ signOut: vi.fn() }));
vi.mock("@/lib/trpc", () => ({
  trpc: { profile: { me: { useQuery: () => ({}) } } },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(["success", "error", "exception"])(
  "clears private data for both consumers on logout (%s)",
  async outcome => {
    if (outcome === "exception")
      vi.mocked(signOut).mockRejectedValue(new Error("offline"));
    else if (outcome === "error")
      vi.mocked(signOut).mockResolvedValue({
        ok: false,
        error: { message: "offline" },
      });
    else vi.mocked(signOut).mockResolvedValue({ ok: true, data: null });
    const cache = new QueryClient();
    cache.setQueryData(["private"], "student data");
    const storage: Record<string, unknown> = {
      "e18-calm-mode": "true",
      "e18-large-text": "true",
      other: "keep",
      removeItem(key: string) {
        delete storage[key];
      },
    };
    vi.stubGlobal("localStorage", storage);
    const consumers: ReturnType<typeof useAuth>[] = [];
    function Consumer() {
      consumers.push(useAuth());
      return null;
    }
    renderToString(
      <QueryClientProvider client={cache}>
        <AuthProvider>
          <Consumer />
          <Consumer />
        </AuthProvider>
      </QueryClientProvider>
    );
    expect(consumers[0]).toBe(consumers[1]);
    await consumers[0].logout();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(cache.getQueryData(["private"])).toBeUndefined();
    expect(storage).toEqual({
      other: "keep",
      removeItem: expect.any(Function),
    });
  }
);
