import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

const keys = { calmMode: "e18-calm-mode", largeText: "e18-large-text" };
type Setting = keyof typeof keys;
type Settings = Record<Setting, boolean>;
const defaults: Settings = { calmMode: false, largeText: false };

function readLocal() {
  try {
    const calm = localStorage.getItem(keys.calmMode);
    const large = localStorage.getItem(keys.largeText);
    if (calm === null && large === null) return null;
    if (
      [calm, large].some(
        value => value !== null && value !== "true" && value !== "false"
      )
    ) {
      console.warn("Invalid browser display preferences. Import skipped.");
      return null;
    }
    return { calmMode: calm === "true", largeText: large === "true" };
  } catch {
    console.warn("Browser display storage unavailable.");
    return null;
  }
}

function clearImported(local: Settings) {
  try {
    for (const key of Object.keys(keys) as Setting[]) {
      // Another tab may have changed the local choice during the request.
      if (localStorage.getItem(keys[key]) === String(local[key]))
        localStorage.removeItem(keys[key]);
    }
  } catch {
    console.warn("Browser display preferences could not be removed.");
  }
}

function useSettings() {
  const { user, loading } = useAuth();
  const { client } = trpc.useUtils();
  const cache = useQueryClient();
  const owner = user?.id ?? null;
  const queryKey = ["displayPreferences", owner] as const;
  const query = useQuery({
    queryKey,
    enabled: !loading,
    // Refocusing the tab must not overwrite a guest's in-memory choices.
    staleTime: owner ? 0 : Infinity,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const local = readLocal();
      if (!owner) return local ?? defaults;
      if (!local)
        return (
          (await client.profile.displayPreferences.query(undefined, {
            signal,
          })) ?? defaults
        );
      const persisted = await client.profile.importDisplayPreferences.mutate(
        local,
        { signal }
      );
      if (!signal.aborted) clearImported(local);
      return persisted;
    },
  });
  const [draft, setDraft] = useState<{
    owner: string | null;
    settings: Settings;
  } | null>(null);
  const write = useMutation({
    // Never queue a local change for replay under a later session.
    networkMode: "always",
    mutationFn: async ({
      key,
      value,
      account,
    }: {
      key: Setting;
      value: boolean;
      account: string | null;
    }) => {
      if (account)
        return client.profile.updateDisplayPreference.mutate({ key, value });
      try {
        localStorage.setItem(keys[key], String(value));
      } catch {
        console.warn("Guest display preferences are available in memory only.");
      }
      return { ...(query.data ?? defaults), [key]: value };
    },
    onSuccess: async (saved, { account }) => {
      const target = ["displayPreferences", account];
      // A focus refresh started before or during the save may still be in flight.
      await cache.cancelQueries({ queryKey: target, exact: true });
      if (cache.getQueryData(target)) cache.setQueryData(target, saved);
    },
    onSettled: (_, __, { account }) => {
      setDraft(current => (current?.owner === account ? null : current));
    },
  });
  const pending = draft?.owner === owner;
  const settings = pending ? draft.settings : (query.data ?? defaults);
  useEffect(() => {
    const root = document.documentElement.classList;
    root.toggle("calm-mode", settings.calmMode);
    root.toggle("large-text", settings.largeText);
    return () => root.remove("calm-mode", "large-text");
  }, [settings.calmMode, settings.largeText]);

  return {
    ...settings,
    signedIn: Boolean(owner),
    disabled: loading || !query.data || pending,
    loadFailed: query.isError,
    saveFailed: write.isError && write.variables.account === owner,
    retry: () => query.refetch(),
    change: (key: Setting, value: boolean) => {
      setDraft({ owner, settings: { ...settings, [key]: value } });
      write.mutate({ key, value, account: owner });
    },
  };
}

const DisplayContext = createContext<ReturnType<typeof useSettings> | null>(
  null
);

export function DisplayPreferencesProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <DisplayContext.Provider value={useSettings()}>
      {children}
    </DisplayContext.Provider>
  );
}

export function useDisplayPreferences() {
  const value = useContext(DisplayContext);
  if (!value) throw new Error("Missing display preferences provider");
  return value;
}
