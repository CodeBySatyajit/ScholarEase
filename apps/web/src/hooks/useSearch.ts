"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildSearchQueryParams,
  EMPTY_SEARCH_FILTERS,
  fetchPopularSearches,
  fetchRecentSearches,
  searchScholarships,
  type CursorPaginationMeta,
  type FacetSummary,
  type PopularQueryItem,
  type RecentQueryItem,
  type ResolvedSearchMode,
  type ScholarshipSearchResult,
  type SearchFiltersState,
  type SearchMode,
  type SearchResponsePayload,
  type SearchSortBy,
  type SortOrder,
} from "@/lib/searchApi";
import { useSearchPagination } from "./useSearchPagination";

export interface UseSearchInitialState {
  initialQuery: string;
  initialMode: SearchMode;
  initialResolvedMode: ResolvedSearchMode;
  initialFilters: SearchFiltersState;
  initialSortBy: SearchSortBy;
  initialSortOrder: SortOrder;
  initialResults: ScholarshipSearchResult[];
  initialPagination: CursorPaginationMeta;
  initialFacets?: FacetSummary;
  initialError?: string;
  initialMeta?: SearchResponsePayload["meta"];
}

export function useSearch(initial: UseSearchInitialState) {
  const [queryInput, setQueryInput] = useState(initial.initialQuery);
  const [committedQuery, setCommittedQuery] = useState(initial.initialQuery);
  const [mode, setMode] = useState<SearchMode>(initial.initialMode);
  const [resolvedMode, setResolvedMode] = useState<ResolvedSearchMode>(
    initial.initialResolvedMode,
  );
  const [filters, setFilters] = useState<SearchFiltersState>(
    initial.initialFilters,
  );
  const [sortBy, setSortBy] = useState<SearchSortBy>(initial.initialSortBy);
  const [sortOrder, setSortOrder] = useState<SortOrder>(
    initial.initialSortOrder,
  );
  const [results, setResults] = useState<ScholarshipSearchResult[]>(
    initial.initialResults,
  );
  const [facets, setFacets] = useState<FacetSummary | undefined>(
    initial.initialFacets,
  );
  const [meta, setMeta] = useState<SearchResponsePayload["meta"] | undefined>(
    initial.initialMeta,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initial.initialError ?? "");
  const [popularSearches, setPopularSearches] = useState<PopularQueryItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentQueryItem[]>([]);

  const {
    pagination,
    setPagination,
    pageNumber,
    pageSize,
    setPageSize,
    resetPagination,
    stepForward,
    stepBackward,
  } = useSearchPagination(initial.initialPagination);

  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);
  const lastSignatureRef = useRef<string>("");

  const syncUrl = useCallback(
    (
      q: string,
      nextMode: SearchMode,
      nextFilters: SearchFiltersState,
      nextSortBy: SearchSortBy,
      nextSortOrder: SortOrder,
      nextLimit: number,
    ) => {
      if (typeof window === "undefined") return;
      const params = buildSearchQueryParams({
        q,
        mode: nextMode !== "auto" ? nextMode : undefined,
        filters: nextFilters,
        sortBy: nextSortBy,
        sortOrder: nextSortOrder,
        limit: nextLimit !== 20 ? nextLimit : undefined,
      });
      const qs = params.toString();
      const targetUrl = qs ? `/scholarships?${qs}` : "/scholarships";
      window.history.replaceState(null, "", targetUrl);
    },
    [],
  );

  const executeSearch = useCallback(
    async (options: {
      q: string;
      mode: SearchMode;
      filters: SearchFiltersState;
      sortBy: SearchSortBy;
      sortOrder: SortOrder;
      limit: number;
      cursor?: string;
      direction?: "next" | "previous";
      force?: boolean;
    }) => {
      const signature = JSON.stringify({
        q: options.q.trim(),
        mode: options.mode,
        filters: options.filters,
        sortBy: options.sortBy,
        sortOrder: options.sortOrder,
        limit: options.limit,
        cursor: options.cursor ?? null,
        direction: options.direction ?? "next",
      });

      if (!options.force && signature === lastSignatureRef.current) {
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestSeq = ++requestSeqRef.current;

      setLoading(true);
      setError("");

      syncUrl(
        options.q.trim(),
        options.mode,
        options.filters,
        options.sortBy,
        options.sortOrder,
        options.limit,
      );

      try {
        const response = await searchScholarships(
          {
            q: options.q.trim(),
            mode: options.mode,
            filters: options.filters,
            sortBy: options.sortBy,
            sortOrder: options.sortOrder,
            limit: options.limit,
            cursor: options.cursor,
            direction: options.direction,
            facets: true,
          },
          controller.signal,
        );

        if (controller.signal.aborted || requestSeqRef.current !== requestSeq) {
          return;
        }

        lastSignatureRef.current = signature;
        setResults(response.results);
        setPagination(response.pagination);
        setResolvedMode(response.resolvedMode);
        if (response.facets) {
          setFacets(response.facets);
        }
        setMeta(response.meta);
      } catch (err) {
        if (controller.signal.aborted || requestSeqRef.current !== requestSeq) {
          return;
        }
        setError(
          err instanceof Error ? err.message : "Could not load search results.",
        );
      } finally {
        if (!controller.signal.aborted && requestSeqRef.current === requestSeq) {
          setLoading(false);
        }
      }
    },
    [setPagination, syncUrl],
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      fetchPopularSearches(6, controller.signal),
      fetchRecentSearches(6, controller.signal),
    ]).then(([popularRes, recentRes]) => {
      if (controller.signal.aborted) return;
      if (popularRes.status === "fulfilled") {
        setPopularSearches(popularRes.value);
      }
      if (recentRes.status === "fulfilled") {
        setRecentSearches(recentRes.value);
      }
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const updateQueryText = useCallback(
    (nextValue: string) => {
      setQueryInput(nextValue);
      if (debounceRef.current) clearTimeout(debounceRef.current);

      debounceRef.current = setTimeout(() => {
        const trimmed = nextValue.trim();
        if (trimmed === committedQuery.trim()) return;
        const nextSortBy = trimmed && sortBy === "newest" ? "relevance" : !trimmed && sortBy === "relevance" ? "newest" : sortBy;
        const nextSortOrder: SortOrder =
          nextSortBy === "relevance" || nextSortBy === "newest" ? "desc" : sortOrder;
        setCommittedQuery(trimmed);
        setSortBy(nextSortBy);
        setSortOrder(nextSortOrder);
        resetPagination();
        void executeSearch({
          q: trimmed,
          mode,
          filters,
          sortBy: nextSortBy,
          sortOrder: nextSortOrder,
          limit: pageSize,
        });
      }, 300);
    },
    [committedQuery, executeSearch, filters, mode, pageSize, resetPagination, sortBy, sortOrder],
  );

  const submitQueryNow = useCallback(
    (overrideQuery?: string) => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      const nextQ = (overrideQuery ?? queryInput).trim();
      setQueryInput(nextQ);
      const nextSortBy =
        nextQ && sortBy === "newest"
          ? "relevance"
          : !nextQ && sortBy === "relevance"
            ? "newest"
            : sortBy;
      const nextSortOrder: SortOrder =
        nextSortBy === "relevance" || nextSortBy === "newest" ? "desc" : sortOrder;
      setCommittedQuery(nextQ);
      setSortBy(nextSortBy);
      setSortOrder(nextSortOrder);
      resetPagination();
      void executeSearch({
        q: nextQ,
        mode,
        filters,
        sortBy: nextSortBy,
        sortOrder: nextSortOrder,
        limit: pageSize,
        force: true,
      });
    },
    [executeSearch, filters, mode, pageSize, queryInput, resetPagination, sortBy, sortOrder],
  );

  const clearQuery = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setQueryInput("");
    setCommittedQuery("");
    const nextSortBy: SearchSortBy = sortBy === "relevance" ? "newest" : sortBy;
    setSortBy(nextSortBy);
    resetPagination();
    void executeSearch({
      q: "",
      mode,
      filters,
      sortBy: nextSortBy,
      sortOrder,
      limit: pageSize,
      force: true,
    });
  }, [executeSearch, filters, mode, pageSize, resetPagination, sortBy, sortOrder]);

  const changeMode = useCallback(
    (nextMode: SearchMode) => {
      setMode(nextMode);
      resetPagination();
      void executeSearch({
        q: committedQuery,
        mode: nextMode,
        filters,
        sortBy,
        sortOrder,
        limit: pageSize,
      });
    },
    [committedQuery, executeSearch, filters, pageSize, resetPagination, sortBy, sortOrder],
  );

  const updateFilters = useCallback(
    (updater: (prev: SearchFiltersState) => SearchFiltersState) => {
      const nextFilters = updater(filters);
      setFilters(nextFilters);
      resetPagination();
      void executeSearch({
        q: committedQuery,
        mode,
        filters: nextFilters,
        sortBy,
        sortOrder,
        limit: pageSize,
      });
    },
    [committedQuery, executeSearch, filters, mode, pageSize, resetPagination, sortBy, sortOrder],
  );

  const toggleFacetValue = useCallback(
    (
      key:
        | "types"
        | "categories"
        | "courseCategories"
        | "educationLevels"
        | "genders"
        | "states"
        | "regions",
      value: string,
    ) => {
      updateFilters((prev) => {
        const current = prev[key];
        const exists = current.some(
          (item) => item.toLowerCase() === value.toLowerCase(),
        );
        const nextValues = exists
          ? current.filter((item) => item.toLowerCase() !== value.toLowerCase())
          : [...current, value];
        return { ...prev, [key]: nextValues };
      });
    },
    [updateFilters],
  );

  const clearAllFilters = useCallback(() => {
    setQueryInput("");
    setCommittedQuery("");
    setMode("auto");
    setFilters(EMPTY_SEARCH_FILTERS);
    setSortBy("newest");
    setSortOrder("desc");
    resetPagination();
    void executeSearch({
      q: "",
      mode: "auto",
      filters: EMPTY_SEARCH_FILTERS,
      sortBy: "newest",
      sortOrder: "desc",
      limit: pageSize,
      force: true,
    });
  }, [executeSearch, pageSize, resetPagination]);

  const applySort = useCallback(
    (nextSortBy: SearchSortBy, nextSortOrder: SortOrder) => {
      setSortBy(nextSortBy);
      setSortOrder(nextSortOrder);
      resetPagination();
      void executeSearch({
        q: committedQuery,
        mode,
        filters,
        sortBy: nextSortBy,
        sortOrder: nextSortOrder,
        limit: pageSize,
      });
    },
    [committedQuery, executeSearch, filters, mode, pageSize, resetPagination],
  );

  const goNextPage = useCallback(() => {
    const step = stepForward();
    if (!step) return;
    void executeSearch({
      q: committedQuery,
      mode,
      filters,
      sortBy,
      sortOrder,
      limit: pageSize,
      cursor: step.cursor,
      direction: step.direction,
    });
  }, [committedQuery, executeSearch, filters, mode, pageSize, sortBy, sortOrder, stepForward]);

  const goPreviousPage = useCallback(() => {
    const step = stepBackward();
    if (!step) return;
    void executeSearch({
      q: committedQuery,
      mode,
      filters,
      sortBy,
      sortOrder,
      limit: pageSize,
      cursor: step.cursor,
      direction: step.direction,
    });
  }, [committedQuery, executeSearch, filters, mode, pageSize, sortBy, sortOrder, stepBackward]);

  const changePageSize = useCallback(
    (nextSize: number) => {
      setPageSize(nextSize);
      resetPagination(nextSize);
      void executeSearch({
        q: committedQuery,
        mode,
        filters,
        sortBy,
        sortOrder,
        limit: nextSize,
      });
    },
    [committedQuery, executeSearch, filters, mode, resetPagination, setPageSize, sortBy, sortOrder],
  );

  const retry = useCallback(() => {
    void executeSearch({
      q: committedQuery,
      mode,
      filters,
      sortBy,
      sortOrder,
      limit: pageSize,
      force: true,
    });
  }, [committedQuery, executeSearch, filters, mode, pageSize, sortBy, sortOrder]);

  return {
    queryInput,
    committedQuery,
    mode,
    resolvedMode,
    filters,
    sortBy,
    sortOrder,
    results,
    facets,
    meta,
    pagination,
    pageNumber,
    pageSize,
    loading,
    error,
    popularSearches,
    recentSearches,
    updateQueryText,
    submitQueryNow,
    clearQuery,
    changeMode,
    updateFilters,
    toggleFacetValue,
    clearAllFilters,
    applySort,
    goNextPage,
    goPreviousPage,
    changePageSize,
    retry,
  };
}
