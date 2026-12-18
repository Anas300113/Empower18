import { hasRecognizedUkDistrict } from "./location-eligibility";
import { publicPages } from "./pages";

export type PublicSeoRoute = {
  title: string;
  description: string;
  canonicalPath: string;
  indexable: boolean;
};

export type JobPostingCandidate = {
  id: string;
  title: string;
  description: string;
  type: string;
  status: string;
  isPublished: boolean;
  classificationNeedsReview: boolean;
  publishedAt: string | Date | null;
  applicationDeadlineAt: string | Date | null;
  expiresAt: string | Date | null;
  nextReviewAt: string | Date | null;
  verifiedAt: string | Date | null;
  verificationEvidence: string | null;
  canonicalUrl: string | null;
  externalApplicationUrl: string | null;
  organisationName: string | null;
  organisationWebsite: string | null;
  location: string | null;
  district: string | null;
  countryCode?: string | null;
  isRemoteEligible?: boolean | null;
  sourceActive: boolean;
  sourceReliability: string | null;
};

function parseDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function resolvePublicOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function createPublicSitemap(origin: string): string {
  const publicOrigin = resolvePublicOrigin(origin);
  if (!publicOrigin) throw new Error("A valid HTTPS public origin is required");
  const urls = Object.keys(publicPages);
  const entries = urls
    .map(
      path =>
        `  <url>\n    <loc>${escapeXml(`${publicOrigin}${path}`)}</loc>\n  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function secureHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function createJobPostingJsonLd(
  item: JobPostingCandidate | { id: string; jobPosting: ReturnType<typeof publicJobPosting> },
  publicOrigin: string | undefined,
  now = new Date()
): Record<string, unknown> | null {
  const origin = resolvePublicOrigin(publicOrigin);
  if (!origin) return null;
  const posting = "jobPosting" in item ? item.jobPosting : publicJobPosting(item, now);
  return posting ? { ...posting, url: `${origin}/app/opening/${encodeURIComponent(item.id)}` } : null;
}

// Evaluate private publication evidence before the detail response leaves the server.
export function publicJobPosting(item: JobPostingCandidate, now = new Date()) {
  const postedAt = parseDate(item.publishedAt);
  const verifiedAt = parseDate(item.verifiedAt);
  const deadline = parseDate(item.applicationDeadlineAt);
  const expiry = parseDate(item.expiresAt);
  const nextReview = parseDate(item.nextReviewAt);
  const validThrough = [deadline, expiry]
    .filter((date): date is Date => date !== null)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const canonicalUrl = secureHttpUrl(item.canonicalUrl);
  const organizationWebsite = secureHttpUrl(item.organisationWebsite);
  const applicationUrl = secureHttpUrl(item.externalApplicationUrl);
  const title = item.title.trim();
  const description = item.description.trim();
  const location = item.district?.trim() || item.location?.trim();
  const countryCode =
    item.countryCode?.trim().toUpperCase() ||
    (hasRecognizedUkDistrict(item.district) ? "GB" : null);

  if (
    !["full_time", "part_time"].includes(item.type) ||
    item.status !== "published" ||
    !item.isPublished ||
    item.classificationNeedsReview ||
    !item.sourceActive ||
    item.sourceReliability !== "healthy" ||
    !item.verificationEvidence?.trim() ||
    !postedAt ||
    !verifiedAt ||
    !nextReview ||
    !validThrough ||
    !canonicalUrl ||
    !item.organisationName?.trim() ||
    !organizationWebsite ||
    !applicationUrl ||
    !location ||
    title.length < 4 ||
    description.length < 80 ||
    postedAt > now ||
    verifiedAt > now ||
    validThrough <= now ||
    nextReview <= now
  ) {
    return null;
  }

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title,
    description: stripMarkup(description),
    datePosted: postedAt.toISOString(),
    validThrough: validThrough.toISOString(),
    employmentType: item.type === "full_time" ? "FULL_TIME" : "PART_TIME",
    hiringOrganization: {
      "@type": "Organization",
      name: item.organisationName.trim(),
      sameAs: organizationWebsite,
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: location,
        ...(countryCode ? { addressCountry: countryCode } : {}),
      },
    },
    directApply: false,
  };
}

export function escapeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function stripMarkup(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
