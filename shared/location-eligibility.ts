export function hasValidUkLocation(countryCode: string | null | undefined) {
  return (
    typeof countryCode === "string" && countryCode.trim().toUpperCase() === "GB"
  );
}

const WARWICKSHIRE_DISTRICTS = new Set([
  "North Warwickshire",
  "Nuneaton & Bedworth",
  "Rugby",
  "Warwick",
  "Stratford-on-Avon",
]);

export function hasRecognizedUkDistrict(district: string | null | undefined) {
  return (
    typeof district === "string" && WARWICKSHIRE_DISTRICTS.has(district.trim())
  );
}

export function hasUkLocationOrRemoteEligibility(
  countryCode: string | null | undefined,
  isRemoteEligible: boolean | null | undefined,
  district?: string | null
) {
  return (
    hasValidUkLocation(countryCode) ||
    (countryCode == null && hasRecognizedUkDistrict(district)) ||
    isRemoteEligible === true
  );
}
