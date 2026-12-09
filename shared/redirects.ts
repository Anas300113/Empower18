const DEFAULT_AUTH_DESTINATION = "/app";

export function safeInternalPath(value: string | null | undefined, fallback = DEFAULT_AUTH_DESTINATION): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  try {
    const parsed = new URL(value, "https://empower18.invalid");
    if (parsed.origin !== "https://empower18.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function authRedirectPath(search: string, fallback = DEFAULT_AUTH_DESTINATION): string {
  return safeInternalPath(new URLSearchParams(search).get("next"), fallback);
}
