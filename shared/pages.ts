export const publicPages = {
  "/": {
    file: "index.html",
    title: "Find your next step after school | Empower18",
    description:
      "Explore current UK opportunities and practical support for your next step after school.",
  },
  "/app/explore": {
    file: "app/explore.html",
    title: "Explore published opportunities | Empower18",
    description:
      "Search and filter current, reviewed opportunities across the UK, with original listing links and source details.",
  },
  "/app/guides": {
    file: "app/guides.html",
    title: "Work experience guides | Empower18",
    description:
      "Explore work experience guides and find links to original sources and practical advice.",
  },
} as const;

export function publicRedirect(path: string, search: string) {
  if (path === "/explore" || path === "/explore/") return "/app/explore" + search;
  if (path === "/guides" || path === "/guides/") return "/app/guides" + search;
  return null;
}

export function publicPage(path: string) {
  return Object.hasOwn(publicPages, path)
    ? publicPages[path as keyof typeof publicPages]
    : undefined;
}

const known = new Set([
  "/start",
  "/signin",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/onboarding",
  "/dashboard",
  "/opportunities",
  "/careers",
  "/applications",
  "/tools/cv",
  "/tools",
  "/notifications",
  "/support",
  "/settings",
  "/admin",
  "/submit-opportunity",
  "/admin/intake",
  "/admin/diagnostics",
  "/app",
  "/app/home",
  "/app/tracker",
  "/app/cv",
  "/app/ucas",
  "/app/mentors",
  "/app/goals",
  "/app/alerts",
  "/app/profile",
  "/app/caseload",
]);

export function isKnownPage(path: string) {
  return (
    known.has(path) ||
    Boolean(publicPage(path)) ||
    /^\/(?:app\/opening|opportunities)\/[^/]+$/.test(path)
  );
}
