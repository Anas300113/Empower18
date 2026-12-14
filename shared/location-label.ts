export type LocationLabelInput = {
  townCity?: string | null;
  district?: string | null;
  location?: string | null;
  region?: string | null;
  countryCode?: string | null;
  isRemoteEligible?: boolean | null;
};

function clean(value: string | null | undefined) {
  return value?.trim().replace(/\s+/g, " ") || null;
}

/** Uses only supplied location fields; never geocodes or estimates distance. */
export function opportunityLocationLabel(item: LocationLabelInput) {
  const place = clean(item.townCity) || clean(item.district) || clean(item.location);
  const region = clean(item.region);
  const countryCode = clean(item.countryCode)?.toUpperCase();
  const segments = [place];

  if (region && region.toLocaleLowerCase() !== place?.toLocaleLowerCase()) {
    segments.push(region);
  }
  if (countryCode === "GB") segments.push("United Kingdom");
  else if (countryCode && countryCode !== "GB") segments.push("Outside the UK");
  if (item.isRemoteEligible) segments.push("Remote eligible");

  const label = segments.filter(Boolean).join(" · ");
  return label || (item.isRemoteEligible ? "Remote eligible" : "Location not supplied");
}
