import { categoryHeader, type BrowserCategory } from "@shared/monitoring";

let enabled = false;
let sent: number[] = [];

export function reportBrowserError(category: BrowserCategory) {
  if (!enabled) return;
  const now = Date.now();
  sent = sent.filter(time => now - time < 60_000);
  if (sent.length >= 5) return;
  sent.push(now);
  void fetch("/api/monitoring", {
    method: "POST",
    mode: "same-origin",
    headers: { [categoryHeader]: category },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    keepalive: true,
  })
    .then(response => {
      if (!response.ok) console.warn("Error report declined.");
    })
    .catch(() => console.warn("Error reporting unavailable."));
}

const scriptError = () => reportBrowserError("script");
const rejection = () => reportBrowserError("rejection");

// Existing same-origin API responses opt the page in without a config request.
export function setErrorReporting(active: boolean) {
  if (enabled === active) return;
  enabled = active;
  if (active) {
    window.addEventListener("error", scriptError);
    window.addEventListener("unhandledrejection", rejection);
  } else {
    window.removeEventListener("error", scriptError);
    window.removeEventListener("unhandledrejection", rejection);
  }
}
