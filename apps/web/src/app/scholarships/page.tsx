import type { Metadata } from "next";
import {
  EMPTY_SEARCH_FILTERS,
  type CursorPaginationMeta,
  type DeadlineStatusFilter,
  type FacetSummary,
  type ResolvedSearchMode,
  type ScholarshipSearchResult,
  type SearchFiltersState,
  type SearchMode,
  type SearchResponsePayload,
  type SearchSortBy,
  type SortOrder,
} from "@/lib/searchApi";
import ScholarshipSearchBrowser from "./ScholarshipSearchBrowser";

export const metadata: Metadata = {
  title: "Browse & Search Scholarships",
  description:
    "Enterprise scholarship discovery with MongoDB Atlas full-text, fuzzy, faceted, and semantic AI hybrid search.",
};

type SearchParams = Record<string, string | string[] | undefined>;
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const MODES: SearchMode[] = ["auto", "keyword", "fuzzy", "semantic", "hybrid"];
const SORT_FIELDS: SearchSortBy[] = [
  "relevance",
  "newest",
  "oldest",
  "alphabetical",
  "deadline",
  "amount",
];

function firstString(value: string | string[] | undefined): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value) && typeof value[0] === "string") return value[0].trim();
  return "";
}

function listParam(value: string | string[] | undefined): string[] {
  if (!value) return [];
  const items = Array.isArray(value) ? value : [value];
  const out: string[] = [];
  for (const item of items) {
    for (const part of item.split(",")) {
      const trimmed = part.trim();
      if (trimmed) out.push(trimmed);
    }
  }
  return out;
}

function parseFilters(params: SearchParams): SearchFiltersState {
  const rawStatus = firstString(params.status);
  const status: DeadlineStatusFilter =
    rawStatus === "active" ||
    rawStatus === "closing_soon" ||
    rawStatus === "expired"
      ? rawStatus
      : "all";

  return {
    ...EMPTY_SEARCH_FILTERS,
    types: listParam(params.type ?? params.types),
    categories: listParam(params.category ?? params.categories),
    courseCategories: listParam(params.courseCategory ?? params.courseCategories),
    educationLevels: listParam(
      params.education ?? params.educationLevels ?? params.classLevel,
    ),
    genders: listParam(params.gender ?? params.genders),
    states: listParam(params.state ?? params.states),
    regions: listParam(params.region ?? params.regions),
    minAmount: firstString(params.minAmount),
    maxAmount: firstString(params.maxAmount),
    deadlineFrom: firstString(params.deadlineFrom),
    deadlineTo: firstString(params.deadlineTo),
    status,
    scope: firstString(params.scope) === "saved" ? "saved" : "public",
  };
}

function parseMode(params: SearchParams): SearchMode {
  const raw = firstString(params.mode);
  return MODES.includes(raw as SearchMode) ? (raw as SearchMode) : "auto";
}

function parseSort(params: SearchParams, hasQuery: boolean): {
  sortBy: SearchSortBy;
  sortOrder: SortOrder;
} {
  const rawSort = firstString(params.sortBy);
  const sortBy: SearchSortBy = SORT_FIELDS.includes(rawSort as SearchSortBy)
    ? (rawSort as SearchSortBy)
    : hasQuery
      ? "relevance"
      : "newest";

  const rawOrder = firstString(params.sortOrder);
  const sortOrder: SortOrder =
    rawOrder === "asc" || rawOrder === "desc"
      ? rawOrder
      : sortBy === "oldest" || sortBy === "alphabetical" || sortBy === "deadline"
        ? "asc"
        : "desc";

  return { sortBy, sortOrder };
}

function parseLimit(params: SearchParams): number {
  const num = Number(firstString(params.limit) || "20");
  return PAGE_SIZE_OPTIONS.includes(num) ? num : 20;
}

async function loadInitialSearch(options: {
  q: string;
  mode: SearchMode;
  filters: SearchFiltersState;
  sortBy: SearchSortBy;
  sortOrder: SortOrder;
  limit: number;
}): Promise<SearchResponsePayload> {
  const apiOrigin =
    process.env.SCHOLAREASE_API_URL ??
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");

  if (!apiOrigin) {
    throw new Error("SCHOLAREASE_API_URL is not configured.");
  }

  const query = new URLSearchParams();
  if (options.q) query.set("q", options.q);
  query.set("mode", options.mode);
  query.set("sortBy", options.sortBy);
  query.set("sortOrder", options.sortOrder);
  query.set("limit", String(options.limit));
  query.set("facets", "true");
  query.set("highlights", "true");

  const f = options.filters;
  if (f.types.length) query.set("type", f.types.join(","));
  if (f.categories.length) query.set("category", f.categories.join(","));
  if (f.courseCategories.length) {
    query.set("courseCategory", f.courseCategories.join(","));
  }
  if (f.educationLevels.length) {
    query.set("education", f.educationLevels.join(","));
  }
  if (f.genders.length) query.set("gender", f.genders.join(","));
  if (f.states.length) query.set("state", f.states.join(","));
  if (f.regions.length) query.set("region", f.regions.join(","));
  if (f.minAmount) query.set("minAmount", f.minAmount);
  if (f.maxAmount) query.set("maxAmount", f.maxAmount);
  if (f.deadlineFrom) query.set("deadlineFrom", f.deadlineFrom);
  if (f.deadlineTo) query.set("deadlineTo", f.deadlineTo);
  if (f.status !== "all") query.set("status", f.status);

  const response = await fetch(
    `${apiOrigin.replace(/\/+$/, "")}/api/v1/search?${query.toString()}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(
      typeof payload.error === "string"
        ? payload.error
        : `Search API returned ${response.status}.`,
    );
  }

  return (await response.json()) as SearchResponsePayload;
}

export default async function ScholarshipsPage({
  searchParams,
}: PageProps<"/scholarships">) {
  const params = await searchParams;
  const q = firstString(params.q) || firstString(params.keyword);
  const mode = parseMode(params);
  const filters = parseFilters(params);
  const { sortBy, sortOrder } = parseSort(params, Boolean(q));
  const limit = parseLimit(params);

  let data: SearchResponsePayload | null = null;
  let loadError = "";

  try {
    data = await loadInitialSearch({
      q,
      mode,
      filters,
      sortBy,
      sortOrder,
      limit,
    });
  } catch (error) {
    console.error("Could not load scholarships via search API.", error);
    loadError =
      error instanceof Error ? error.message : "Unable to load scholarships.";
  }

  const initialScholarships: ScholarshipSearchResult[] = data?.results ?? [];
  const initialPagination: CursorPaginationMeta = data?.pagination ?? {
    strategy: "search_sequence_token",
    pageSize: limit,
    hasNextPage: false,
    hasPreviousPage: false,
    nextCursor: null,
    previousCursor: null,
    estimatedTotal: null,
  };
  const initialFacets: FacetSummary | undefined = data?.facets;
  const initialResolvedMode: ResolvedSearchMode =
    data?.resolvedMode ?? "keyword";

  return (
    <ScholarshipSearchBrowser
      initialScholarships={initialScholarships}
      initialPagination={initialPagination}
      initialFacets={initialFacets}
      initialQuery={q}
      initialMode={mode}
      initialResolvedMode={initialResolvedMode}
      initialFilters={filters}
      initialSortBy={sortBy}
      initialSortOrder={sortOrder}
      initialError={loadError}
      initialMeta={data?.meta}
    />
  );
}
