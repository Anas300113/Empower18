import { Bookmark, ChevronDown, Search, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useSearchParams } from "wouter";
import {
  OPPORTUNITY_PAGE_SIZE,
  parseOpportunitySearch,
  updateOpportunitySearch,
} from "@shared/opportunity-search";
import { EmptyState } from "@/pages/workspace/components/controls";
import {
  type OpportunityApiItem,
  formatOpportunityDate,
  toOpening,
  isSavedOpportunity,
} from "@/pages/workspace/opportunity";

export default function PathwaysScreen({
  navigate,
}: {
  navigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const [urlParams, setUrlParams] = useSearchParams();
  const rawSearch = urlParams.toString();
  const filters = trpc.opportunities.filters.useQuery();
  const catalogue = trpc.opportunities.summary.useQuery();
  const parsedSearch = useMemo(
    () => parseOpportunitySearch(rawSearch, filters.data),
    [rawSearch, filters.data]
  );
  const searchState = parsedSearch.state;
  const [searchDraft, setSearchDraft] = useState(searchState.search ?? "");

  useEffect(() => {
    setSearchDraft(searchState.search ?? "");
  }, [searchState.search]);

  useEffect(() => {
    if (!filters.data || parsedSearch.normalizedSearch === rawSearch) return;
    setUrlParams(parsedSearch.normalizedSearch, { replace: true });
  }, [filters.data, parsedSearch.normalizedSearch, rawSearch, setUrlParams]);

  useEffect(() => {
    const nextSearch = searchDraft.trim().slice(0, 120);
    if (nextSearch === (searchState.search ?? "")) return;
    const timer = window.setTimeout(() => {
      setUrlParams(
        current =>
          updateOpportunitySearch(
            current.toString(),
            { q: nextSearch || null },
            filters.data
          ),
        { replace: true }
      );
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filters.data, searchDraft, searchState.search, setUrlParams]);

  const updateParams = (
    patch: Parameters<typeof updateOpportunitySearch>[1],
    replace = false
  ) => {
    setUrlParams(
      current =>
        updateOpportunitySearch(current.toString(), patch, filters.data),
      { replace }
    );
  };

  const query = trpc.opportunities.list.useQuery(
    {
      search: searchState.search,
      route: (searchState.route || undefined) as never,
      category: searchState.category,
      type: (searchState.type || undefined) as never,
      district: (searchState.district || undefined) as never,
      area: searchState.area,
      page: searchState.page,
      pageSize: OPPORTUNITY_PAGE_SIZE,
      sort: searchState.sort,
    },
    { enabled: Boolean(filters.data) }
  );
  const saved = trpc.opportunities.savedList.useQuery(undefined, {
    enabled: Boolean(user),
  });
  const utils = trpc.useUtils();
  const save = trpc.opportunities.save.useMutation({
    onSuccess: () => utils.opportunities.savedList.invalidate(),
    onError: error => toast.error(error.message),
  });
  const unsave = trpc.opportunities.unsave.useMutation({
    onSuccess: () => utils.opportunities.savedList.invalidate(),
    onError: error => toast.error(error.message),
  });
  const toggleSave = (id: string) => {
    if (!user) {
      toast.error("Sign in to save opportunities.");
      return;
    }
    const current = isSavedOpportunity(saved.data, id);
    (current ? unsave : save).mutate({ opportunityId: id });
  };
  const list = (query.data?.items || []).map(item =>
    toOpening(item as OpportunityApiItem)
  );
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / OPPORTUNITY_PAGE_SIZE));

  useEffect(() => {
    if (query.data && searchState.page > pageCount) {
      setUrlParams(
        current =>
          updateOpportunitySearch(
            current.toString(),
            { page: pageCount },
            filters.data
          ),
        { replace: true }
      );
    }
  }, [filters.data, pageCount, query.data, searchState.page, setUrlParams]);

  const clear = () => {
    setSearchDraft("");
    updateParams({
      q: null,
      route: null,
      category: null,
      type: null,
      district: null,
      area: null,
      sort: null,
    });
  };
  const loading = filters.isLoading || query.isLoading || catalogue.isLoading;
  const failed = filters.isError || query.isError || catalogue.isError;

  return (
    <>
      <div className="page-heading">
        <h1>Find the role.</h1>
        <p>
          Published opportunities across the UK.{" "}
          <span className="sample-tag">Live catalogue</span>
        </p>
      </div>
      <label className="search-field">
        <Search size={19} />
        <span className="sr-only">Search openings</span>
        <input
          value={searchDraft}
          onChange={event => setSearchDraft(event.target.value)}
          placeholder="Search roles, employers or places"
        />
      </label>
      <div className="explore-filters">
        <div className="filter-row" role="group" aria-label="Filter by route">
          <button
            aria-pressed={!searchState.route}
            className={`filter-chip ${!searchState.route ? "is-selected" : ""}`}
            onClick={() => updateParams({ route: null })}
          >
            All routes
          </button>
          {(filters.data?.routes || []).map(item => (
            <button
              key={item}
              aria-pressed={searchState.route === item}
              className={`filter-chip ${searchState.route === item ? "is-selected" : ""}`}
              onClick={() => updateParams({ route: item })}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="select-wrap">
          <span className="sr-only">Location area</span>
          <select
            value={searchState.area ?? ""}
            onChange={event =>
              updateParams({ area: event.target.value || null })
            }
          >
            <option value="">All areas</option>
            <option value="near_me">Near me</option>
            <option value="west_midlands">West Midlands</option>
            <option value="uk">Anywhere in the UK</option>
            <option value="remote">Remote</option>
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-wrap">
          <span className="sr-only">District</span>
          <select
            value={searchState.district ?? ""}
            onChange={event =>
              updateParams({ district: event.target.value || null })
            }
          >
            <option value="">All districts</option>
            {(filters.data?.districts || []).map(item => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Category</span>
          <select
            value={searchState.category ?? ""}
            onChange={event =>
              updateParams({ category: event.target.value || null })
            }
          >
            <option value="">All categories</option>
            {(filters.data?.categories || []).map(item => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Opportunity type</span>
          <select
            value={searchState.type ?? ""}
            onChange={event =>
              updateParams({ type: event.target.value || null })
            }
          >
            <option value="">All types</option>
            {(filters.data?.types || []).map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Sort</span>
          <select
            value={searchState.sort}
            onChange={event => updateParams({ sort: event.target.value })}
          >
            <option value="closing_soonest">Closing soonest</option>
            <option value="newest">Newest</option>
            <option value="title">A–Z</option>
            <option value="travel">Near / travel preference first</option>
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <div className="list-result-label" aria-live="polite">
        {loading
          ? "Loading published opportunities…"
          : `${total} published opportunit${total === 1 ? "y" : "ies"}`}
      </div>
      {failed && (
        <EmptyState
          title="We could not load opportunities"
          text="Try again in a moment."
          action="Retry"
          onAction={() => {
            void filters.refetch();
            void query.refetch();
            void catalogue.refetch();
          }}
        />
      )}
      {!failed && loading && (
        <ul
          className="opening-list"
          aria-label="Loading opportunities"
          aria-busy="true"
        >
          {Array.from({ length: 4 }, (_, index) => (
            <li className="opening-skeleton" key={index} aria-hidden="true">
              <span />
              <span />
              <span />
            </li>
          ))}
        </ul>
      )}
      {!failed && !loading && (
        <ul className="opening-list">
          {list.map(item => (
            <li
              key={item.id}
              className={`opening-row pastel-${item.category === "Internship" ? "peach" : item.category === "University" ? "lilac" : item.category === "Job" ? "mint" : "pink"}`}
            >
              <span className="list-category">{item.category}</span>
              <button
                className="opening-row-title"
                onClick={() => navigate(`/app/opening/${item.id}`)}
              >
                <strong>{item.title}</strong>
                <span>
                  {item.employer} · {item.location} · {item.detail}
                </span>
                <small>
                  {item.sourceName || "Source not recorded"} · Checked{" "}
                  {formatOpportunityDate(
                    item.sourceLastChecked,
                    "check date unavailable"
                  )}{" "}
                  · Verified{" "}
                  {formatOpportunityDate(
                    item.verifiedAt,
                    "verification unavailable"
                  )}
                </small>
              </button>
              <span className="status-tag">{item.closing}</span>
              <button
                className={`save-button ${isSavedOpportunity(saved.data, item.id) ? "saved" : ""}`}
                aria-label={`${isSavedOpportunity(saved.data, item.id) ? "Remove" : "Save"} ${item.title}`}
                aria-pressed={isSavedOpportunity(saved.data, item.id)}
                onClick={() => toggleSave(item.id)}
              >
                <Bookmark
                  size={18}
                  fill={
                    isSavedOpportunity(saved.data, item.id)
                      ? "currentColor"
                      : "none"
                  }
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading &&
        !failed &&
        !list.length &&
        catalogue.isSuccess &&
        ((catalogue.data?.total ?? 0) === 0 ? (
          <EmptyState
            title="No live opportunities are available yet"
            text="The verified catalogue currently has no live published opportunities. Source checking and verification are required before listings appear. You can prepare while you wait."
            action="Browse all opportunities"
            onAction={clear}
          />
        ) : (
          <EmptyState
            title="No published opportunities match those filters"
            text="Live, verified opportunities exist, but none match these filters. Widen your search or clear filters."
            action="Clear filters"
            onAction={clear}
          />
        ))}
      {!failed && !loading && total > 0 && (
        <nav className="explore-pagination" aria-label="Opportunity pages">
          <button
            type="button"
            onClick={() =>
              updateParams({ page: Math.max(1, searchState.page - 1) })
            }
            disabled={searchState.page <= 1}
          >
            Previous
          </button>
          <span aria-live="polite">
            Page {searchState.page} of {pageCount}
          </span>
          <button
            type="button"
            onClick={() =>
              updateParams({ page: Math.min(pageCount, searchState.page + 1) })
            }
            disabled={searchState.page >= pageCount}
          >
            Next
          </button>
        </nav>
      )}
      <p className="data-note">
        <ShieldCheck size={15} />
        Live listings are published only after source verification and review.
      </p>
    </>
  );
}
