// ─────────────────────────────────────────────────────────────────────────────
// Workopia listings connector
//
// Source: https://raw.githubusercontent.com/workopia/UK-Graduate-Jobs/main/.github/scripts/listings.json
// The source is a daily-generated, public JSON snapshot. Imported records are
// kept unpublished by the shared ingestion pipeline until reviewed.
// ─────────────────────────────────────────────────────────────────────────────

import { z } from "zod";
import type {
  CanonicalOpportunity,
  ConnectorConfig,
  OpportunityConnector,
  SyncOptions,
} from "./base";

const WORKOPIA_URL =
  "https://raw.githubusercontent.com/workopia/UK-Graduate-Jobs/main/.github/scripts/listings.json";

const listingSchema = z.object({
  id: z.string().min(1),
  source: z.string().optional(),
  company_name: z.string().min(1),
  company_hi_slug: z.string().nullable().optional(),
  title: z.string().min(1),
  location: z.string().nullable().optional(),
  skills: z.string().nullable().optional(),
  sponsorship: z.boolean().optional(),
  hot: z.boolean().optional(),
  date_posted: z
    .string()
    .refine(
      value =>
        /^\d{4}-\d{2}-\d{2}$/.test(value) ||
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value),
      "Workopia date_posted must be an ISO date or datetime"
    )
    .nullable()
    .optional(),
  active: z.boolean().optional(),
  url: z
    .string()
    .url()
    .refine(value => {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        url.hostname === "workopia.io" && url.pathname.startsWith("/jobs/")
      );
    }, "Workopia listing URL must use https://workopia.io/jobs/"),
  category: z.string().nullable().optional(),
  tier: z.string().nullable().optional(),
  salary_display: z.string().nullable().optional(),
});

const payloadSchema = z.object({
  meta: z.object({ as_of: z.string().optional() }).passthrough(),
  listings: z.array(listingSchema),
});

type WorkopiaListing = z.infer<typeof listingSchema>;

function mapType(
  tier: string | null | undefined,
  title: string
): { type: string; needsReview: boolean } {
  const value = `${tier ?? ""} ${title}`.toLowerCase();
  if (value.includes("apprent"))
    return { type: "apprenticeship", needsReview: false };
  if (value.includes("intern"))
    return { type: "internship", needsReview: false };
  if (value.includes("trainee"))
    return { type: "traineeship", needsReview: false };
  return { type: "full_time", needsReview: true };
}

function mapRoute(
  type: string,
  tier: string | null | undefined
): string | null {
  if (type === "apprenticeship") return "Apprenticeship";
  if (type === "internship") return "Internship";
  if (tier === "Graduate") return "Graduate";
  if (tier === "Entry-level") return "Entry-level job";
  return null;
}

function parseSalaryRange(salary: string | null | undefined): {
  min: number | null;
  max: number | null;
} {
  if (!salary) return { min: null, max: null };
  // Only normalize explicit annual salaries. Hourly/weekly/monthly values are
  // intentionally left as text because guessing an annual multiplier is unsafe.
  if (/\b(?:per\s+hour|hourly|p\s*\/\s*h|per\s+week|weekly|per\s+month|monthly)\b/i.test(salary))
    return { min: null, max: null };
  const values = [...salary.replace(/,/g, "").matchAll(/(?:£\s*)?(\d+(?:\.\d+)?)\s*k?\b/gi)]
    .map(match => Number(match[1]) * (/k\b/i.test(match[0]) ? 1000 : 1))
    .filter(value => Number.isFinite(value));
  if (values.length === 0) return { min: null, max: null };
  return { min: values[0], max: values[1] ?? values[0] };
}

function toCanonical(listing: WorkopiaListing): CanonicalOpportunity {
  const mappedType = mapType(listing.tier, listing.title);
  const skills = listing.skills
    ? listing.skills
        .split(",")
        .map(skill => skill.trim())
        .filter(Boolean)
    : [];
  const description = [
    `${listing.title} at ${listing.company_name}.`,
    listing.location ? `Location: ${listing.location}.` : null,
    listing.skills ? `Key skills: ${listing.skills}.` : null,
    listing.salary_display
      ? `Published compensation: ${listing.salary_display}.`
      : null,
    "Details and application are available on Workopia.",
  ]
    .filter(Boolean)
    .join(" ");
  const salary = parseSalaryRange(listing.salary_display);

  return {
    sourceRecordId: listing.id,
    canonicalUrl: listing.url,
    externalApplicationUrl: listing.url,
    title: listing.title,
    description,
    summary: `${listing.title} — ${listing.company_name}`,
    type: mappedType.type,
    category: listing.category ?? null,
    route: mapRoute(mappedType.type, listing.tier),
    location: listing.location ?? null,
    deliveryMethod: null,
    isRemoteEligible:
      /\bremote\b/i.test(listing.location ?? "") &&
      !/\bhybrid\b/i.test(listing.location ?? ""),
    requiredSkills: skills,
    salaryMin: salary.min,
    salaryMax: salary.max,
    compensationText: listing.salary_display ?? null,
    applicationOpensAt: null,
    expiresAt: null,
    applicationInstructions:
      "Confirm the listing is still open on the Workopia application page before applying.",
    organisationName: listing.company_name,
    organisationWebsite: listing.company_hi_slug
      ? `https://workopia.io/hi/companies/${listing.company_hi_slug}`
      : undefined,
    classificationNeedsReview: mappedType.needsReview,
  };
}

export class WorkopiaConnector implements OpportunityConnector {
  readonly id = "workopia";
  readonly providerName = "Workopia UK Graduate Jobs";
  readonly providerHost = "raw.githubusercontent.com" as const;
  readonly capabilities = {
    supportsPagination: false,
    supportsRateLimitHeaders: false,
    requiresAuth: false,
  };
  readonly rateLimit = { requestsPerMinute: 30 };

  constructor(_config?: ConnectorConfig) {}

  async healthCheck() {
    try {
      const response = await fetch(WORKOPIA_URL, {
        method: "HEAD",
        signal: AbortSignal.timeout(15_000),
      });
      return {
        ok: response.ok,
        message: `${response.status} ${response.statusText}`,
      };
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "Workopia health check failed",
      };
    }
  }

  async fetchOpportunities(options?: SyncOptions) {
    if (options?.cursor) {
      return { items: [], nextCursor: null, hasMore: false };
    }
    const response = await fetch(WORKOPIA_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`Workopia listings request failed: ${response.status}`);
    }
    const payload = payloadSchema.parse(await response.json());
    const items = payload.listings
      .filter(listing => listing.active !== false)
      .map(toCanonical);
    return { items, nextCursor: null, hasMore: false };
  }
}
