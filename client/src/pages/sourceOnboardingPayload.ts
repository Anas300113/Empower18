export type SourceOnboardingProvider =
  | "ashby"
  | "greenhouse"
  | "lever"
  | "workopia";

export function buildSourceOnboardingPayload(input: {
  name: string;
  provider: SourceOnboardingProvider;
  boardName: string;
  rightsHolderName: string;
  permissionEvidenceReference: string;
  permissionGrantedAt: string;
  approvedCanonicalDomains: string;
  approvedApplicationDomains: string;
  officialUrl: string;
}) {
  const payload = {
    name: input.name.trim(),
    provider: input.provider,
    rightsHolderName: input.rightsHolderName.trim(),
    permissionEvidenceReference: input.permissionEvidenceReference.trim(),
    permissionGrantedAt: input.permissionGrantedAt,
    approvedCanonicalDomains: input.approvedCanonicalDomains
      .split(",")
      .map(domain => domain.trim())
      .filter(Boolean),
    approvedApplicationDomains: input.approvedApplicationDomains
      .split(",")
      .map(domain => domain.trim())
      .filter(Boolean),
    officialUrl: input.officialUrl.trim() || undefined,
    manualOnly: input.provider === "workopia",
  };

  return input.provider === "workopia"
    ? payload
    : { ...payload, boardName: input.boardName.trim() };
}
