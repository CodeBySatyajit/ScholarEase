"use client";

import type {
  CursorPaginationMeta,
  ScholarshipSearchResult,
  SearchResponsePayload,
} from "@/lib/searchApi";
import ScholarshipCard from "@/app/scholarships/ScholarshipCard";
import SearchLoading from "./SearchLoading";
import styles from "./SearchResults.module.css";

function formatResultCountLabel(
  resultsCount: number,
  pagination: CursorPaginationMeta,
  pageNumber: number,
  pageSize: number,
) {
  if (resultsCount === 0) {
    return {
      line: "0 matching scholarships",
      badge: "0 results",
    };
  }

  const start = (pageNumber - 1) * pageSize + 1;
  const end = start + resultsCount - 1;
  const total = pagination.estimatedTotal;

  if (typeof total === "number" && total >= end) {
    const totalFormatted = `${total.toLocaleString("en-IN")}${pagination.totalIsLowerBound ? "+" : ""}`;
    return {
      line: `Showing ${start}–${end} of ${totalFormatted} scholarships`,
      badge: `${totalFormatted} ${total === 1 ? "result" : "results"}`,
    };
  }

  return {
    line: `Showing ${start}–${end} matching scholarships`,
    badge: `${resultsCount} ${resultsCount === 1 ? "result" : "results"}`,
  };
}

export default function SearchResults({
  results,
  pagination,
  pageNumber,
  pageSize,
  query,
  meta,
  loading,
  error,
  onRetry,
  onClear,
}: {
  results: ScholarshipSearchResult[];
  pagination: CursorPaginationMeta;
  pageNumber: number;
  pageSize: number;
  query: string;
  meta?: SearchResponsePayload["meta"];
  loading: boolean;
  error: string;
  onRetry: () => void;
  onClear: () => void;
}) {
  const countLabels = formatResultCountLabel(
    results.length,
    pagination,
    pageNumber,
    pageSize,
  );

  return (
    <div aria-live="polite" aria-busy={loading}>
      <header className={styles.header}>
        <div>
          <h2 id="results-title">Scholarship opportunities</h2>
          <p className={styles.statusLine}>
            {loading && results.length === 0 ? "Searching..." : countLabels.line}
          </p>
        </div>

        <div className={styles.badges}>
          <span className={styles.countBadge} aria-label="Matching results count">
            {countLabels.badge}
          </span>
        </div>
      </header>

      {meta?.usedFallback && meta.fallbackReason && (
        <p className={styles.notice} role="status">
          {meta.fallbackReason}
        </p>
      )}

      {error ? (
        <div className={styles.message} role="alert">
          <h3>Search is temporarily unavailable</h3>
          <p>{error}</p>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={onRetry}
          >
            Try again
          </button>
        </div>
      ) : loading && results.length === 0 ? (
        <SearchLoading count={6} />
      ) : results.length > 0 ? (
        <div className={`${styles.cardList} ${loading ? styles.dimmed : ""}`}>
          {results.map((scholarship) => (
            <ScholarshipCard
              key={scholarship._id}
              scholarship={scholarship}
              highlights={scholarship.highlights}
            />
          ))}
        </div>
      ) : (
        <div className={styles.message}>
          <h3>No scholarships found</h3>
          <p>
            {query
              ? `No records matched "${query}" with the selected filters.`
              : "Try removing one or more filters."}
          </p>
          <div className={styles.emptyActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={onClear}
            >
              Reset search &amp; filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
