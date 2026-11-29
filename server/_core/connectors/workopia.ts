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
  company_hi_slug: z.string().optional(),
  title: z.string().min(1),
  location: z.string().nullable().optional(),
  skills: z.string().nullable().optional(),
  sponsorship: z.boolean().optional(),
  hot: z.boolean().optional(),
  date_posted: z.string().datetime({ offset: true }).nullable().optional(),
  active: z.boolean().optional(),
  url: z.string().url(),
  category: z.string().nullable().optional(),
  tier: z.string().nullable().optional(),
  salary_display: z.string().nullable().optional(),
});

const payloadSchema = z.object({
  meta: z.object({ as_of: z.string().optional() }).passthrough(),
  listings: z.array(listingSchema),
});

type WorkopiaListing = z.infer<typeof listingSchema>;

function mapType(tier: string | null | undefined, title: string): string {
  const value = `${tier ?? ""} ${title}`.toLowerCase();
  if (value.includes("apprent")) return "apprenticeship";
  if (value.includes("intern")) return "internship";
  if (value.includes("trainee")) return "traineeship";
  return "full_time";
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

function parseSalary(salary: string | null | undefined): number | null {
  if (!salary) return null;
  const match = salary.replace(/,/g, "").match(/£\s*(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function toCanonical(listing: WorkopiaListing): CanonicalOpportunity {
  const type = mapType(listing.tier, listing.title);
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
  const salary = parseSalary(listing.salary_display);
  const postedAt = listing.date_posted ? new Date(listing.date_posted) : null;

  return {
    sourceRecordId: listing.id,
    canonicalUrl: listing.url,
    externalApplicationUrl: listing.url,
    title: listing.title,
    description,
    summary: `${listing.title} — ${listing.company_name}`,
    type,
    category: listing.category ?? null,
    route: mapRoute(type, listing.tier),
    location: listing.location ?? null,
    deliveryMethod: null,
    isRemoteEligible: /remote|hybrid/i.test(listing.location ?? ""),
    requiredSkills: skills,
    salaryMin: salary,
    salaryMax: salary,
    compensationText: listing.salary_display ?? null,
    applicationOpensAt: postedAt,
    expiresAt: null,
    applicationInstructions:
      "Confirm the listing is still open on the Workopia application page before applying.",
    organisationName: listing.company_name,
    organisationWebsite: listing.company_hi_slug
      ? `https://workopia.io/hi/companies/${listing.company_hi_slug}`
      : undefined,
    firstSeenAt: postedAt,
    lastSeenAt: new Date(),
    classificationNeedsReview: ![
      "apprenticeship",
      "internship",
      "traineeship",
      "full_time",
    ].includes(type),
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
      const response = await fetch(WORKOPIA_URL, { method: "HEAD" });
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
