export const reportingHeader = "X-E18-Reporting";
export const categoryHeader = "X-E18-Error";
export const browserCategories = ["script", "rejection", "render"] as const;
export type BrowserCategory = (typeof browserCategories)[number];
