import { getSession, onAuthStateChange } from "@/_core/auth";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/_core/auth";
import {
  getAuthSessionSnapshot,
  refreshAuthSession,
  setAuthSession,
  subscribeAuthSession,
} from "./authSessionStore";

vi.mock("@/_core/auth", () => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

const session: Session = {
  access_token: "local",
  refresh_token: "local",
  expires_in: 3600,
  token_type: "bearer",
  user: {
    id: "student",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-01-01T00:00:00Z",
  },
};

function pendingSession() {
  let resolve!: (value: Awaited<ReturnType<typeof getSession>>) => void;
  const pending = new Promise<Awaited<ReturnType<typeof getSession>>>(done => {
    resolve = done;
  });
  vi.mocked(getSession).mockReturnValueOnce(pending);
  return async () => {
    resolve({ ok: true, data: session });
    await pending;
  };
}

describe("shared auth session store", () => {
  afterEach(() => {
    vi.resetAllMocks();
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

  it("ignores late restoration after an auth event", async ({
    onTestFinished,
  }) => {
    vi.mocked(onAuthStateChange).mockReturnValue(vi.fn());
    const restore = pendingSession();
    onTestFinished(subscribeAuthSession(vi.fn()));
    vi.mocked(onAuthStateChange).mock.calls[0][0]("SIGNED_OUT", null);
    await restore();
    expect(getAuthSessionSnapshot()).toEqual({ loading: false, session: null });
  });

  it("rejects stale callbacks and pending reads across provider remounts", async ({
    onTestFinished,
  }) => {
    vi.mocked(onAuthStateChange).mockReturnValue(vi.fn());
    const restore = pendingSession();
    const unsubscribe = subscribeAuthSession(vi.fn());
    const previous = vi.mocked(onAuthStateChange).mock.calls[0][0];
    unsubscribe();
    vi.mocked(getSession).mockResolvedValueOnce({ ok: true, data: null });
    onTestFinished(subscribeAuthSession(vi.fn()));
    await restore();
    previous("SIGNED_IN", session);
    expect(getAuthSessionSnapshot()).toEqual({ loading: false, session: null });
  });

  it("does not let a refresh undo a subsequent logout", async ({
    onTestFinished,
  }) => {
    vi.mocked(onAuthStateChange).mockReturnValue(vi.fn());
    vi.mocked(getSession).mockResolvedValueOnce({ ok: true, data: session });
    onTestFinished(subscribeAuthSession(vi.fn()));
    await Promise.resolve();
    const finish = pendingSession();
    const refreshing = refreshAuthSession();
    setAuthSession(null);
    await finish();
    expect(await refreshing).toBe(true);
    expect(getAuthSessionSnapshot()).toEqual({ loading: false, session: null });
  });

  it("keeps the current user on a failed refresh, then accepts a successful one", async ({
    onTestFinished,
  }) => {
    vi.mocked(onAuthStateChange).mockReturnValue(vi.fn());
    vi.mocked(getSession)
      .mockResolvedValueOnce({ ok: true, data: session })
      .mockResolvedValueOnce({ ok: false, error: { message: "offline" } })
      .mockResolvedValueOnce({ ok: true, data: null });
    onTestFinished(subscribeAuthSession(vi.fn()));
    await Promise.resolve();
    expect(await refreshAuthSession()).toBe(false);
    expect(getAuthSessionSnapshot().session).toEqual(session);
    expect(await refreshAuthSession()).toBe(true);
    expect(getAuthSessionSnapshot().session).toBeNull();
  });
});
