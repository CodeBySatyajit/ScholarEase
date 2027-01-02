"use client";

import { apiRequest } from "./api";

export type SearchMode = "auto" | "keyword" | "fuzzy" | "semantic" | "hybrid";
export type ResolvedSearchMode = "keyword" | "fuzzy" | "semantic" | "hybrid";
export type SearchSortBy =
  | "relevance"
  | "newest"
  | "oldest"
  | "alphabetical"
  | "deadline"
  | "amount";
export type SortOrder = "asc" | "desc";
export type DeadlineStatusFilter = "all" | "active" | "closing_soon" | "expired";
export type SearchScope = "public" | "saved";

export interface SearchFiltersState {
  types: string[];
  categories: string[];
  courseCategories: string[];
  educationLevels: string[];
  genders: string[];
  states: string[];
  regions: string[];
  minAmount: string;
  maxAmount: string;
  deadlineFrom: string;
  deadlineTo: string;
  status: DeadlineStatusFilter;
  scope: SearchScope;
}

export const EMPTY_SEARCH_FILTERS: SearchFiltersState = {
  types: [],
  categories: [],
  courseCategories: [],
  educationLevels: [],
  genders: [],
  states: [],
  regions: [],
  minAmount: "",
  maxAmount: "",
  deadlineFrom: "",
  deadlineTo: "",
  status: "all",
  scope: "public",
};

export interface HighlightSegment {
  value: string;
  type: "hit" | "text";
}

export interface SearchHighlight {
  path: string;
  score?: number;
  texts: HighlightSegment[];
}

export interface ScholarshipSearchResult {
  _id: string;
  title: string;
  type: string;
  Amount: number;
  Deadline: string;
  Eligibility: string;
  About?: string;
  Benefits?: string;
  Region?: string;
  Documents?: string;
  ApplyLink?: string;
  Gender?: string;
  Category?: string;
  CourseCategory?: string;
  State?: string;
  Education?: string;
  Note?: string;
  createdAt?: string;
  updatedAt?: string;
  score?: number;
  highlights?: SearchHighlight[];
  matchSource?: ResolvedSearchMode;
}

export interface FacetBucket {
  value: string;
  count: number;
}

export interface FacetSummary {
  type: FacetBucket[];
  category: FacetBucket[];
  courseCategory: FacetBucket[];
  education: FacetBucket[];
  gender: FacetBucket[];
  state: FacetBucket[];
  region: FacetBucket[];
  amountRange: FacetBucket[];
  deadlineStatus: FacetBucket[];
}

export interface CursorPaginationMeta {
  strategy: "search_sequence_token" | "hybrid_candidate_keyset" | "database_keyset";
  pageSize: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  nextCursor: string | null;
  previousCursor: string | null;
  estimatedTotal: number | null;
  totalIsLowerBound?: boolean;
  candidatePoolSize?: number;
}

export interface SearchResponsePayload {
  success: true;
  query: string;
  requestedMode: SearchMode;
  resolvedMode: ResolvedSearchMode;
  results: ScholarshipSearchResult[];
  pagination: CursorPaginationMeta;
  facets?: FacetSummary;
  meta: {
    executionTimeMs: number;
    sortBy: SearchSortBy;
    sortOrder: SortOrder;
    usedFallback: boolean;
    fallbackReason?: string;
    strategyReason: string;
  };
}

export interface AutocompleteSuggestion {
  id: string;
  title: string;
  type: string;
  category?: string;
  state?: string;
  amount: number;
  deadline: string;
  source: "scholarship" | "popular" | "recent";
  highlights: HighlightSegment[];
}

export interface SuggestionsResponsePayload {
  success: true;
  query: string;
  suggestions: AutocompleteSuggestion[];
  popularMatches: string[];
  recentMatches: string[];
}

export interface PopularQueryItem {
  query: string;
  count: number;
  lastSearchedAt: string;
}

export interface RecentQueryItem {
  query: string;
  mode: string;
  searchedAt: string;
}

export function buildSearchQueryParams(options: {
  q?: string;
  mode?: SearchMode;
  filters?: Partial<SearchFiltersState>;
  sortBy?: SearchSortBy;
  sortOrder?: SortOrder;
  limit?: number;
  cursor?: string;
  direction?: "next" | "previous";
  facets?: boolean;
  highlights?: boolean;
}): URLSearchParams {
  const params = new URLSearchParams();
  const q = options.q?.trim();
  if (q) params.set("q", q);
  if (options.mode) params.set("mode", options.mode);
  if (options.sortBy) params.set("sortBy", options.sortBy);
  if (options.sortOrder) params.set("sortOrder", options.sortOrder);
  if (options.limit) params.set("limit", String(options.limit));
  if (options.cursor) params.set("cursor", options.cursor);
  if (options.direction) params.set("direction", options.direction);
  if (options.facets) params.set("facets", "true");
  if (options.highlights !== undefined) {
    params.set("highlights", options.highlights ? "true" : "false");
  }

  const f = options.filters;
  if (f) {
    if (f.types?.length) params.set("type", f.types.join(","));
    if (f.categories?.length) params.set("category", f.categories.join(","));
    if (f.courseCategories?.length) {
      params.set("courseCategory", f.courseCategories.join(","));
    }
    if (f.educationLevels?.length) {
      params.set("education", f.educationLevels.join(","));
    }
    if (f.genders?.length) params.set("gender", f.genders.join(","));
    if (f.states?.length) params.set("state", f.states.join(","));
    if (f.regions?.length) params.set("region", f.regions.join(","));
    if (f.minAmount?.trim()) params.set("minAmount", f.minAmount.trim());
    if (f.maxAmount?.trim()) params.set("maxAmount", f.maxAmount.trim());
    if (f.deadlineFrom?.trim()) params.set("deadlineFrom", f.deadlineFrom.trim());
    if (f.deadlineTo?.trim()) params.set("deadlineTo", f.deadlineTo.trim());
    if (f.status && f.status !== "all") params.set("status", f.status);
    if (f.scope && f.scope !== "public") params.set("scope", f.scope);
  }

  return params;
}

export async function searchScholarships(
  options: {
    q: string;
    mode: SearchMode;
    filters: SearchFiltersState;
    sortBy: SearchSortBy;
    sortOrder: SortOrder;
    limit: number;
    cursor?: string;
    direction?: "next" | "previous";
    facets?: boolean;
  },
  signal?: AbortSignal,
): Promise<SearchResponsePayload> {
  const params = buildSearchQueryParams({
    ...options,
    highlights: true,
  });
  return apiRequest<SearchResponsePayload>(`search?${params.toString()}`, {
    signal,
  });
}

export async function fetchSearchSuggestions(
  q: string,
  filters?: Partial<SearchFiltersState>,
  limit = 6,
  signal?: AbortSignal,
): Promise<SuggestionsResponsePayload> {
  const params = buildSearchQueryParams({ q, filters, limit });
  return apiRequest<SuggestionsResponsePayload>(
    `search/suggestions?${params.toString()}`,
    { signal },
  );
}

export async function fetchSearchFacets(
  q: string,
  filters: SearchFiltersState,
  signal?: AbortSignal,
): Promise<{ success: true; facets: FacetSummary }> {
  const params = buildSearchQueryParams({ q, filters });
  return apiRequest<{ success: true; facets: FacetSummary }>(
    `search/facets?${params.toString()}`,
    { signal },
  );
}

export async function fetchPopularSearches(
  limit = 6,
  signal?: AbortSignal,
): Promise<PopularQueryItem[]> {
  const res = await apiRequest<{ success: true; popular: PopularQueryItem[] }>(
    `search/popular?limit=${limit}`,
    { signal },
  );
  return res.popular;
}

export async function fetchRecentSearches(
  limit = 6,
  signal?: AbortSignal,
): Promise<RecentQueryItem[]> {
  const res = await apiRequest<{ success: true; recent: RecentQueryItem[] }>(
    `search/recent?limit=${limit}`,
    { signal },
  );
  return res.recent;
}
