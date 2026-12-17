import {
  createJobPostingJsonLd,
  escapeJsonLd,
  type publicJobPosting,
  resolvePublicOrigin,
} from "@shared/seo";

const origin = resolvePublicOrigin(import.meta.env.VITE_PUBLIC_ORIGIN);
const jsonLdId = "e18-opportunity-jsonld";

type RouteMetadata = {
  title: string;
  description: string;
  canonicalPath: string | null;
  indexable: boolean;
  structuredData?: Record<string, unknown> | null;
};

function ensureMeta(attribute: "name" | "property", key: string) {
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`
  );
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  return element;
}

function setMeta(attribute: "name" | "property", key: string, value: string) {
  ensureMeta(attribute, key).content = value;
}

function removeCanonical() {
  document.head.querySelector('link[rel="canonical"]')?.remove();
}

function setCanonical(path: string | null) {
  if (!origin || !path) {
    removeCanonical();
    document.head.querySelector('meta[property="og:url"]')?.remove();
    return;
  }
  let link = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]'
  );
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.append(link);
  }
  link.href = new URL(path, origin).href;
  setMeta("property", "og:url", link.href);
}

export function applyRouteMetadata(metadata: RouteMetadata) {
  document.title = metadata.title;
  setMeta("name", "description", metadata.description);
  setMeta("property", "og:title", metadata.title);
  setMeta("property", "og:description", metadata.description);
  setMeta("property", "og:type", "website");
  setMeta("property", "og:site_name", "Empower18");
  setMeta("name", "twitter:card", "summary");
  setMeta("name", "twitter:title", metadata.title);
  setMeta("name", "twitter:description", metadata.description);
  setCanonical(metadata.indexable ? metadata.canonicalPath : null);

  let robots = document.head.querySelector<HTMLMetaElement>(
    'meta[name="robots"]'
  );
  if (metadata.indexable) {
    robots?.remove();
  } else {
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.append(robots);
    }
    robots.content = "noindex,follow";
  }

  document.getElementById(jsonLdId)?.remove();
  if (metadata.indexable && metadata.structuredData) {
    const script = document.createElement("script");
    script.id = jsonLdId;
    script.type = "application/ld+json";
    script.textContent = escapeJsonLd(metadata.structuredData);
    document.head.append(script);
  }
}

export function applyWorkspaceMetadata(path: string) {
  const normalizedPath = path.split("?")[0].replace(/\/$/, "") || "/";
  if (/^\/app\/opening\/[^/]+$/.test(normalizedPath)) return;
  if (normalizedPath === "/") {
    applyRouteMetadata({
      title: "Find your next step after school | Empower18",
      description:
        "Explore current UK opportunities and practical support for your next step after school.",
      canonicalPath: "/",
      indexable: true,
    });
    return;
  }
  if (normalizedPath === "/app/explore") {
    applyRouteMetadata({
      title: "Explore published opportunities | Empower18",
      description:
        "Search and filter current, reviewed opportunities across the UK, with original listing links and source details.",
      canonicalPath: "/app/explore",
      indexable: true,
    });
    return;
  }
  applyRouteMetadata({
    title: "Empower18 student workspace",
    description: "Private tools and next steps in your Empower18 workspace.",
    canonicalPath: null,
    indexable: false,
  });
}

export function applyOpportunityMetadata(
  id: string,
  item: { id: string; title: string; description: string; jobPosting: ReturnType<typeof publicJobPosting> } | null,
  failed = false
) {
  if (!item || failed) {
    applyRouteMetadata({
      title: "Opportunity unavailable | Empower18",
      description: "This opportunity could not be confirmed in the live catalogue.",
      canonicalPath: null,
      indexable: false,
    });
    return;
  }
  const description = item.description.replace(/\s+/g, " ").trim();
  applyRouteMetadata({
    title: `${item.title} | Empower18 opportunities`,
    description:
      description.length > 155
        ? `${description.slice(0, 152).trimEnd()}…`
        : description,
    canonicalPath: `/app/opening/${encodeURIComponent(id)}`,
    indexable: true,
    structuredData: createJobPostingJsonLd(
      item,
      import.meta.env.VITE_PUBLIC_ORIGIN
    ),
  });
}
