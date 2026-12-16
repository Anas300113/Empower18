import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/lib/trpc";
import { formatDeadlineCountdown } from "@shared/deadlines";
import { opportunityLocationLabel } from "@shared/location-label";

type Category =
  | "Apprenticeship"
  | "University"
  | "Internship"
  | "Job"
  | "Graduate";

export type Opening = {
  id: string;
  category: Category;
  title: string;
  employer: string;
  location: string;
  detail: string;
  closing: string;
  deadlineAt?: string | Date | null;
  level: string;
  pay: string;
  description: string;
  requirements: string[];
  externalApplicationUrl?: string | null;
  canonicalUrl?: string | null;
  sourceName?: string | null;
  sourceOfficialUrl?: string | null;
  sourceLastChecked?: string | Date | null;
  verifiedAt?: string | Date | null;
  minAge?: number | null;
  maxAge?: number | null;
};

export type OpportunityApiItem =
  inferRouterOutputs<AppRouter>["opportunities"]["list"]["items"][number];

export function formatOpportunityDate(
  value: string | Date | null | undefined,
  fallback = "No closing date"
) {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? fallback
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function opportunityCategory(item: OpportunityApiItem): Category {
  const label = item.route || item.category || item.type;
  if (/university|course/i.test(label)) return "University";
  if (/intern|work experience/i.test(label)) return "Internship";
  if (/employment|job|part_time|full_time/i.test(label)) return "Job";
  if (/graduate/i.test(label)) return "Graduate";
  return "Apprenticeship";
}

export function toOpening(item: OpportunityApiItem): Opening {
  const category = opportunityCategory(item);
  return {
    id: item.id,
    category,
    title: item.title,
    employer: item.organisationName || "Organisation not supplied",
    location: opportunityLocationLabel(item),
    detail: [item.route || item.type.replaceAll("_", " "), item.deliveryMethod]
      .filter(Boolean)
      .join(" · "),
    closing: formatDeadlineCountdown(item.applicationDeadlineAt),
    deadlineAt: item.applicationDeadlineAt,
    level:
      item.qualificationRequirements ||
      item.route ||
      item.type.replaceAll("_", " "),
    pay: item.compensationText || "Pay details not supplied",
    description: item.description || item.summary || "No description supplied.",
    requirements: [
      item.educationRequirements,
      ...(item.requiredSkills || []),
    ].filter(Boolean) as string[],
    externalApplicationUrl: item.externalApplicationUrl,
    canonicalUrl: item.canonicalUrl,
    sourceName: item.sourceName,
    sourceOfficialUrl: item.sourceOfficialUrl,
    sourceLastChecked: item.sourceLastChecked,
    verifiedAt: item.verifiedAt,
    minAge: item.minAge,
    maxAge: item.maxAge,
  };
}
