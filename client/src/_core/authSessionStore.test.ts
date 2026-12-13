import { getSession, onAuthStateChange } from "@/_core/auth";
import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribeAuthSession } from "./authSessionStore";

vi.mock("@/_core/auth", () => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

describe("shared auth session store", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("uses one Supabase listener until its last subscriber leaves", () => {
    const stopListener = vi.fn();
    vi.mocked(getSession).mockResolvedValue({ ok: true, data: null });
    vi.mocked(onAuthStateChange).mockReturnValue(stopListener);

    const firstSubscriber = vi.fn();
    const secondSubscriber = vi.fn();
    const unsubscribeFirst = subscribeAuthSession(firstSubscriber);
    const unsubscribeSecond = subscribeAuthSession(secondSubscriber);

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(onAuthStateChange).toHaveBeenCalledTimes(1);

    unsubscribeFirst();
    expect(stopListener).not.toHaveBeenCalled();

    unsubscribeSecond();
    expect(stopListener).toHaveBeenCalledTimes(1);
  });
});
