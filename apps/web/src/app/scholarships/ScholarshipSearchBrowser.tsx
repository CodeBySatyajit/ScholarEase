"use client";

import { useEffect, useState } from "react";
import { apiRequest, type SessionData } from "@/lib/api";
import type {
  CursorPaginationMeta,
  FacetSummary,
  ResolvedSearchMode,
  ScholarshipSearchResult,
  SearchFiltersState,
  SearchMode,
  SearchResponsePayload,
  SearchSortBy,
  SortOrder,
} from "@/lib/searchApi";
import { useSearch } from "@/hooks/useSearch";
import SearchBox from "@/components/search/SearchBox";
import SearchFacets from "@/components/search/SearchFacets";
import SearchFilters from "@/components/search/SearchFilters";
import SearchResults from "@/components/search/SearchResults";
import SearchPagination from "@/components/search/SearchPagination";
import styles from "./page.module.css";

export default function ScholarshipSearchBrowser({
  initialScholarships,
  initialPagination,
  initialFacets,
  initialQuery,
  initialMode,
  initialResolvedMode,
  initialFilters,
  initialSortBy,
  initialSortOrder,
  initialError = "",
  initialMeta,
}: {
  initialScholarships: ScholarshipSearchResult[];
  initialPagination: CursorPaginationMeta;
  initialFacets?: FacetSummary;
  initialQuery: string;
  initialMode: SearchMode;
  initialResolvedMode: ResolvedSearchMode;
  initialFilters: SearchFiltersState;
  initialSortBy: SearchSortBy;
  initialSortOrder: SortOrder;
  initialError?: string;
  initialMeta?: SearchResponsePayload["meta"];
}) {
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<SessionData>("session", { signal: controller.signal })
      .then((session) => {
        if (!controller.signal.aborted) {
          setIsSignedIn(Boolean(session.user));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const search = useSearch({
    initialQuery,
    initialMode,
    initialResolvedMode,
    initialFilters,
    initialSortBy,
    initialSortOrder,
    initialResults: initialScholarships,
    initialPagination,
    initialFacets,
    initialError,
    initialMeta,
  });

  return (
    <main className={styles.page}>
      <h1 className={styles.visuallyHidden}>Browse and search scholarships</h1>

      <div className={styles.shell}>
        <SearchBox
          value={search.queryInput}
          filters={search.filters}
          loading={search.loading}
          popularSearches={search.popularSearches}
          recentSearches={search.recentSearches}
          onChange={search.updateQueryText}
          onSubmit={search.submitQueryNow}
          onClear={search.clearQuery}
        />

        <div className={styles.layout}>
          <SearchFacets
            facets={search.facets}
            filters={search.filters}
            isSignedIn={isSignedIn}
            onToggleFacet={search.toggleFacetValue}
            onUpdateFilters={search.updateFilters}
            onClearAll={search.clearAllFilters}
          />

          <section className={styles.results} aria-labelledby="results-title">
            <SearchFilters
              query={search.committedQuery}
              filters={search.filters}
              sortBy={search.sortBy}
              sortOrder={search.sortOrder}
              onClearQuery={search.clearQuery}
              onUpdateFilters={search.updateFilters}
              onToggleFacet={search.toggleFacetValue}
              onSortChange={search.applySort}
              onClearAll={search.clearAllFilters}
            />

            <SearchResults
              results={search.results}
              pagination={search.pagination}
              pageNumber={search.pageNumber}
              pageSize={search.pageSize}
              query={search.committedQuery}
              meta={search.meta}
              loading={search.loading}
              error={search.error}
              onRetry={search.retry}
              onClear={search.clearAllFilters}
            />

            <SearchPagination
              pagination={search.pagination}
              pageNumber={search.pageNumber}
              pageSize={search.pageSize}
              loading={search.loading}
              onPrevious={search.goPreviousPage}
              onNext={search.goNextPage}
              onChangePageSize={search.changePageSize}
            />
          </section>
        </div>
      </div>
    </main>
  );
}
