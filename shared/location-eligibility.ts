export function hasValidUkLocation(countryCode: string | null | undefined) {
  return (
    typeof countryCode === "string" && countryCode.trim().toUpperCase() === "GB"
  );
}

export function hasUkLocationOrRemoteEligibility(
  countryCode: string | null | undefined,
  isRemoteEligible: boolean | null | undefined
) {
  return hasValidUkLocation(countryCode) || isRemoteEligible === true;
}
