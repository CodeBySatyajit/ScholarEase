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
export type PaginationDirection = "next" | "previous";
export type DeadlineStatusFilter = "all" | "active" | "closing_soon" | "expired";
export type SearchScope = "public" | "saved" | "admin";

export interface SearchFilters {
  types?: string[];
  categories?: string[];
  courseCategories?: string[];
  educationLevels?: string[];
  genders?: string[];
  states?: string[];
  regions?: string[];
  minAmount?: number;
  maxAmount?: number;
  deadlineFrom?: Date;
  deadlineTo?: Date;
  status?: DeadlineStatusFilter;
  scope?: SearchScope;
}

export interface SearchActorContext {
  actorType: "anonymous" | "user" | "admin";
  actorId: string | null;
  sessionHash: string | null;
  savedScholarshipIds?: string[];
}

export interface HighlightSegment {
  value: string;
  type: "hit" | "text";
}

export interface SearchHighlight {
  path: string;
  score?: number;
  texts: HighlightSegment[];
}

export interface ScholarshipSearchItem {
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

export interface SearchQueryInput {
  q: string;
  mode: SearchMode;
  filters: SearchFilters;
  sortBy: SearchSortBy;
  sortOrder?: SortOrder;
  limit: number;
  cursor?: string;
  direction: PaginationDirection;
  includeFacets: boolean;
  includeHighlights: boolean;
}

export interface SearchResponsePayload {
  success: true;
  query: string;
  requestedMode: SearchMode;
  resolvedMode: ResolvedSearchMode;
  results: ScholarshipSearchItem[];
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

export interface IndexHealthReport {
  ready: boolean;
  checkedAt: string;
  indexes: Array<{
    name: string;
    type: string;
    status: string;
    queryable: boolean;
    exists: boolean;
  }>;
}
