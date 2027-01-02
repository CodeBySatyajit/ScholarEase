"use client";

import { useEffect, useRef, useState } from "react";
import PaginationControls from "@/components/PaginationControls";
import { apiRequest, type PaginationInfo } from "@/lib/api";
import ScholarshipCard, { type Scholarship } from "./ScholarshipCard";
import styles from "./page.module.css";

const filterKeys = [
  "keyword",
  "classLevel",
  "gender",
  "state",
  "category",
  "courseCategory",
  "type",
] as const;
type FilterKey = (typeof filterKeys)[number];
type Filters = Partial<Record<FilterKey, string>>;

export default function ScholarshipSearchBrowser({
  initialScholarships,
  initialPagination,
  initialFilters,
  initialSortBy,
  initialSortOrder,
  initialError = "",
  educationLevels,
  states,
  categories,
  courseCategories,
}: {
  initialScholarships: Scholarship[];
  initialPagination: PaginationInfo;
  initialFilters: Filters;
  initialSortBy: string;
  initialSortOrder: string;
  initialError?: string;
  educationLevels: string[];
  states: string[];
  categories: string[];
  courseCategories: string[];
}) {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [keyword, setKeyword] = useState(initialFilters.keyword ?? "");
  const [sortBy, setSortBy] = useState(initialSortBy);
  const [sortOrder, setSortOrder] = useState(initialSortOrder);
  const [page, setPage] = useState(initialPagination.currentPage);
  const [pageSize, setPageSize] = useState(initialPagination.pageSize);
  const [scholarships, setScholarships] = useState(initialScholarships);
  const [pagination, setPagination] = useState(initialPagination);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const requestRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function fetchResults(nextFilters: Filters, nextPage: number, nextPageSize: number, nextSortBy: string, nextSortOrder: string) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError("");

    const query = new URLSearchParams();
    for (const key of filterKeys) {
      const value = nextFilters[key]?.trim();
      if (value) query.set(key, value);
    }
    query.set("page", String(nextPage));
    query.set("limit", String(nextPageSize));
    query.set("sortBy", nextSortBy);
    query.set("sortOrder", nextSortOrder);

    apiRequest<{ success: boolean; scholarships: Scholarship[]; pagination: PaginationInfo }>(
      `scholarships?${query.toString()}`,
      { signal: controller.signal },
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        setScholarships(response.scholarships);
        setPagination(response.pagination);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(requestError instanceof Error ? requestError.message : "Could not load scholarships.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    requestRef.current?.abort();
  }, []);

  function updateKeyword(value: string) {
    setKeyword(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const nextFilters = { ...filters, keyword: value.trim() };
      setFilters(nextFilters);
      setPage(1);
      fetchResults(nextFilters, 1, pageSize, sortBy, sortOrder);
    }, 400);
  }

  function clearSearch() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setKeyword("");
    const nextFilters = { ...filters, keyword: "" };
    setFilters(nextFilters);
    setPage(1);
    fetchResults(nextFilters, 1, pageSize, sortBy, sortOrder);
  }

  function applyFilter(key: FilterKey, value: string) {
    const nextFilters = { ...filters, [key]: value };
    setFilters(nextFilters);
    setPage(1);
    fetchResults(nextFilters, 1, pageSize, sortBy, sortOrder);
  }

  function applySorting(nextSortBy: string, nextSortOrder: string) {
    setSortBy(nextSortBy);
    setSortOrder(nextSortOrder);
    setPage(1);
    fetchResults(filters, 1, pageSize, nextSortBy, nextSortOrder);
  }

  return (
    <main className={styles.page}>
      <h1 className={styles.visuallyHidden}>Browse scholarships</h1>
      <div className={styles.layout}>
        <aside className={styles.filterPanel} aria-labelledby="filter-title">
          <h2 id="filter-title">Filter</h2>
          <div className={styles.filterForm}>
            <label className={styles.filterField}>
              <span>Search scholarships</span>
              <div className={styles.searchField}>
                <span className={styles.searchIcon} aria-hidden="true">⌕</span>
                <input
                  type="search"
                  maxLength={200}
                  value={keyword}
                  onChange={(event) => updateKeyword(event.target.value)}
                  placeholder="Title, eligibility, benefits..."
                  aria-label="Search scholarships"
                />
                {keyword && (
                  <button type="button" onClick={clearSearch} aria-label="Clear search">×</button>
                )}
              </div>
            </label>

            <label className={styles.filterField}>
              <span>Education level</span>
              <select value={filters.classLevel ?? ""} onChange={(event) => applyFilter("classLevel", event.target.value)}>
                <option value="">All</option>
                {educationLevels.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Scholarship type</span>
              <select value={filters.type ?? ""} onChange={(event) => applyFilter("type", event.target.value)}>
                <option value="">All</option>
                <option value="Government">Government</option>
                <option value="Private">Private</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Gender</span>
              <select value={filters.gender ?? ""} onChange={(event) => applyFilter("gender", event.target.value)}>
                <option value="">All</option>
                <option value="Female">Female</option>
                <option value="Both">General</option>
              </select>
            </label>
            <label className={styles.filterField}>
              <span>State</span>
              <select value={filters.state ?? ""} onChange={(event) => applyFilter("state", event.target.value)}>
                <option value="">All</option>
                {states.map((state) => <option key={state} value={state}>{state}</option>)}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Category</span>
              <select value={filters.category ?? ""} onChange={(event) => applyFilter("category", event.target.value)}>
                <option value="">All</option>
                {categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Course category</span>
              <select value={filters.courseCategory ?? ""} onChange={(event) => applyFilter("courseCategory", event.target.value)}>
                <option value="">All</option>
                {courseCategories.map((course) => <option key={course} value={course}>{course}</option>)}
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Sort by</span>
              <select value={sortBy} onChange={(event) => applySorting(event.target.value, sortOrder)}>
                <option value="updatedAt">Recently updated</option>
                <option value="Deadline">Deadline</option>
                <option value="Amount">Amount</option>
                <option value="title">Title</option>
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Sort order</span>
              <select value={sortOrder} onChange={(event) => applySorting(sortBy, event.target.value)}>
                <option value="desc">Descending</option>
                <option value="asc">Ascending</option>
              </select>
            </label>
            <button className={styles.clearButton} type="button" onClick={() => {
              setKeyword("");
              setFilters({});
              setSortBy("updatedAt");
              setSortOrder("desc");
              setPage(1);
              fetchResults({}, 1, pageSize, "updatedAt", "desc");
            }}>
              Clear Filters
            </button>
          </div>
        </aside>
        <section className={styles.results} aria-labelledby="results-title" aria-busy={loading}>
          <header className={styles.resultsHeader}>
            <h2 id="results-title">Scholarship opportunities</h2>
            {loading && <p role="status">Searching...</p>}
          </header>
          {error ? (
            <div className={styles.message} role="alert">
              <h3>Scholarships are temporarily unavailable</h3>
              <p>{error}</p>
              <button className={styles.retryButton} type="button" onClick={() => fetchResults(filters, page, pageSize, sortBy, sortOrder)}>Try again</button>
            </div>
          ) : scholarships.length > 0 ? (
            <div className={styles.cardList}>
              {scholarships.map((scholarship) => <ScholarshipCard key={scholarship._id} scholarship={scholarship} />)}
            </div>
          ) : (
            <div className={styles.message}>
              <h3>No scholarships found</h3>
              <p>{keyword ? "Try a different keyword or remove one or more filters." : "Try changing or removing one or more filters."}</p>
              <button className={styles.retryButton} type="button" onClick={clearSearch}>Clear search</button>
            </div>
          )}
          <PaginationControls
            pagination={pagination}
            loading={loading}
            onNavigate={(nextPage, nextPageSize) => {
              setPage(nextPage);
              setPageSize(nextPageSize);
              fetchResults(filters, nextPage, nextPageSize, sortBy, sortOrder);
            }}
          />
        </section>
      </div>
    </main>
  );
}
