import { signOut as supabaseSignOut, type User } from "@/_core/auth";
import {
  getAuthSessionSnapshot,
  refreshAuthSession,
  setAuthSession,
  subscribeAuthSession,
} from "@/_core/authSessionStore";
import { trpc } from "@/lib/trpc";
import { useQueryClient } from "@tanstack/react-query";
import {
  createElement,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

type AuthContextValue = {
  user: User | null;
  session: ReturnType<typeof getAuthSessionSnapshot>["session"];
  loading: boolean;
  isAuthenticated: boolean;
  roles: string[];
  profileError: unknown;
  profileLoading: boolean;
  refresh: () => Promise<boolean>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const sessionState = useSyncExternalStore(
    subscribeAuthSession,
    getAuthSessionSnapshot,
    getAuthSessionSnapshot
  );
  const profileQuery = trpc.profile.me.useQuery(undefined, {
    enabled: Boolean(sessionState.session),
    retry: false,
  });
  const user = sessionState.session?.user ?? null;

  const refresh = useCallback(() => refreshAuthSession(), []);

  const logout = useCallback(async () => {
    try {
      await supabaseSignOut();
    } catch {
      // The local session and private cache are cleared even if sign-out fails.
    } finally {
      setAuthSession(null);
      queryClient.clear();
      if (typeof localStorage !== "undefined") {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith("e18-")) localStorage.removeItem(key);
        }
      }
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session: sessionState.session,
      loading: sessionState.loading,
      isAuthenticated: Boolean(user),
      roles: profileQuery.data?.roles ?? [],
      profileError: profileQuery.error,
      profileLoading: Boolean(sessionState.session) && profileQuery.isLoading,
      refresh,
      logout,
    }),
    [
      user,
      sessionState,
      profileQuery.data?.roles,
      profileQuery.error,
      profileQuery.isLoading,
      refresh,
      logout,
    ]
  );

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(options?: UseAuthOptions) {
  const auth = useContext(AuthContext);
  if (!auth) {
    throw new Error("useAuth must be used within the shared AuthProvider");
  }

  const {
    redirectOnUnauthenticated = false,
    redirectPath = "/login",
  } = options ?? {};
  useEffect(() => {
    if (
      !redirectOnUnauthenticated ||
      auth.loading ||
      auth.isAuthenticated ||
      typeof window === "undefined"
    ) {
      return;
    }
    window.location.assign(redirectPath);
  }, [auth.isAuthenticated, auth.loading, redirectOnUnauthenticated, redirectPath]);

  return auth;
}
