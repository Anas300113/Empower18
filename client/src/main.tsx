import { trpc } from "@/lib/trpc";
import { setErrorReporting } from "@/lib/errorReporting";
import { reportingHeader } from "@shared/monitoring";
import { UNAUTHED_ERR_MSG } from "@shared/const";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { AuthProvider } from "./_core/hooks/useAuth";
import { DisplayPreferencesProvider } from "./contexts/DisplayPreferences";
import { getAccessToken } from "./_core/auth";
import "./index.css";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

const queryClient = new QueryClient();

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;

  const isUnauthorized = error.message === UNAUTHED_ERR_MSG;

  if (!isUnauthorized) return;

  window.location.assign("/login");
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      async headers() {
        const accessToken = await getAccessToken();
        return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
      },
      async fetch(input, init) {
        const response = await globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
        });
        setErrorReporting(response.headers.get(reportingHeader) === "1");
        return response;
      },
    }),
  ],
});

if (
  typeof window !== "undefined" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches
) {
  const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
  const raf = (time: number) => {
    lenis.raf(time);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);
  document.addEventListener("click", event => {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest?.(
      'a[href^="#"]'
    ) as HTMLAnchorElement | null;
    if (!anchor) return;
    const id = anchor.getAttribute("href");
    if (!id || id === "#") return;
    const el = document.querySelector(id);
    if (el) {
      event.preventDefault();
      if (anchor.classList.contains("skip-link")) {
        (el as HTMLElement).focus({ preventScroll: true });
      }
      lenis.scrollTo(el as HTMLElement, { offset: -72 });
    }
  });
}

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <DisplayPreferencesProvider>
          <App />
        </DisplayPreferencesProvider>
      </AuthProvider>
    </QueryClientProvider>
  </trpc.Provider>
);
