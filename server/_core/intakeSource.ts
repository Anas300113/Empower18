import type { OpportunitySource } from "../../drizzle/schema";
import { hostMatchesDomain } from "./approvedDomain";
import { listingSchema } from "../../shared/intake";

export function permitted(source: OpportunitySource) {
  return (
    source.isActive &&
    source.reliabilityStatus === "healthy" &&
    Boolean(
      source.rightsHolderName?.trim() &&
        source.permissionEvidenceReference?.trim() &&
        source.permissionGrantedAt &&
        source.permissionGrantedAt <= new Date() &&
        source.republishingPermissionEvidence?.trim() &&
        source.approvedDomains.length &&
        source.approvedRecruitmentProviderDomains.length &&
        source.connectorId !== "workopia"
    )
  );
}
export function permittedLinks(
  source: OpportunitySource,
  canonical: string | null,
  application: string | null
) {
  const first = listingSchema.shape.canonicalUrl.safeParse(canonical);
  const second = listingSchema.shape.applicationUrl.safeParse(application);
  return (
    permitted(source) &&
    first.success &&
    second.success &&
    source.approvedDomains.some(domain =>
      hostMatchesDomain(new URL(first.data).hostname, domain)
    ) &&
    source.approvedRecruitmentProviderDomains.some(domain =>
      hostMatchesDomain(new URL(second.data).hostname, domain)
    )
  );
}
