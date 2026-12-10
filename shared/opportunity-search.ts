export const OPPORTUNITY_PAGE_SIZE = 20;
export const MAX_OPPORTUNITY_PAGE = 10_000;

export type OpportunitySort = "closing_soonest" | "newest" | "title";

export type OpportunityFilterOptions = {
  districts: readonly string[];
  routes: readonly string[];
  categories: readonly string[];
  types: readonly string[];
};

export type OpportunitySearchState = {
  search?: string;
  route?: string;
  category?: string;
  type?: string;
  district?: string;
  sort: OpportunitySort;
  page: number;
};

export type ParsedOpportunitySearch = {
  state: OpportunitySearchState;
  normalizedSearch: string;
};

export type OpportunitySearchPatch = Partial<
  Record<
    "q" | "route" | "category" | "type" | "district" | "sort" | "page",
    string | number | null
  >
>;

const MANAGED_KEYS = new Set([
  "q",
  "route",
  "category",
  "type",
  "district",
  "sort",
  "page",
]);
const SORTS = new Set<OpportunitySort>(["closing_soonest", "newest", "title"]);

function first(params: URLSearchParams, key: string) {
  return params.getAll(key)[0] ?? undefined;
}

function enumValue(
  raw: string | undefined,
  values: readonly string[] | undefined
) {
  if (!raw) return undefined;
  return values && values.includes(raw) ? raw : undefined;
}

/**
 * Parse and canonicalize Explore query state. Invalid or repeated managed
 * values are removed; unrelated parameters (for example campaign tags) remain.
 */
export function parseOpportunitySearch(
  search: string,
  options?: OpportunityFilterOptions
): ParsedOpportunitySearch {
  const params = new URLSearchParams(search);
  const rawSearch = first(params, "q");
  const query = rawSearch?.trim().slice(0, 120) || undefined;
  const rawPage = first(params, "page");
  const pageValue = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : NaN;
  const page =
    Number.isSafeInteger(pageValue) &&
    pageValue >= 1 &&
    pageValue <= MAX_OPPORTUNITY_PAGE
      ? pageValue
      : 1;
  const rawSort = first(params, "sort") as OpportunitySort | undefined;
  const sort = rawSort && SORTS.has(rawSort) ? rawSort : "closing_soonest";

  const state: OpportunitySearchState = {
    search: query,
    route: enumValue(first(params, "route"), options?.routes),
    category: enumValue(first(params, "category"), options?.categories),
    type: enumValue(first(params, "type"), options?.types),
    district: enumValue(first(params, "district"), options?.districts),
    sort,
    page,
  };

  const normalized = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (!MANAGED_KEYS.has(key)) normalized.append(key, value);
  }
  if (state.search) normalized.set("q", state.search);
  if (state.route) normalized.set("route", state.route);
  if (state.category) normalized.set("category", state.category);
  if (state.type) normalized.set("type", state.type);
  if (state.district) normalized.set("district", state.district);
  if (state.sort !== "closing_soonest") normalized.set("sort", state.sort);
  if (state.page !== 1) normalized.set("page", String(state.page));

  return { state, normalizedSearch: normalized.toString() };
}

export function updateOpportunitySearch(
  search: string,
  patch: OpportunitySearchPatch,
  options?: OpportunityFilterOptions
) {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === "") params.delete(key);
    else params.set(key, String(value));
  }
  if (!("page" in patch)) params.delete("page");
  return parseOpportunitySearch(params.toString(), options).normalizedSearch;
}
