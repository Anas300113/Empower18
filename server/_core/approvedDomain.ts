export function normaliseDomain(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^\.+|\.+$/g, "");
}

export function hostMatchesDomain(host: string, domain: string) {
  const normalisedHost = normaliseDomain(host);
  const normalisedDomain = normaliseDomain(domain);
  return (
    Boolean(normalisedDomain) &&
    (normalisedHost === normalisedDomain ||
      normalisedHost.endsWith(`.${normalisedDomain}`))
  );
}
