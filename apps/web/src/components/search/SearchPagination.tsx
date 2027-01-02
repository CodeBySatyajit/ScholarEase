"use client";

import type { CursorPaginationMeta } from "@/lib/searchApi";
import styles from "./SearchPagination.module.css";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export default function SearchPagination({
  pagination,
  pageNumber,
  pageSize,
  loading,
  onPrevious,
  onNext,
  onChangePageSize,
}: {
  pagination: CursorPaginationMeta;
  pageNumber: number;
  pageSize: number;
  loading: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onChangePageSize: (nextSize: number) => void;
}) {
  return (
    <nav
      className={styles.pagination}
      aria-label="Search results pagination"
      aria-busy={loading}
    >
      <div className={styles.summary}>
        <span>
          Page {pageNumber}
          {typeof pagination.estimatedTotal === "number"
            ? ` · ${pagination.estimatedTotal.toLocaleString("en-IN")}${pagination.totalIsLowerBound ? "+" : ""} results`
            : ""}
        </span>

        <label className={styles.limitSelect}>
          <span>Rows per page</span>
          <select
            value={pageSize}
            disabled={loading}
            onChange={(event) => onChangePageSize(Number(event.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          onClick={onPrevious}
          disabled={loading || !pagination.hasPreviousPage}
          aria-label="Previous search page"
        >
          ← Previous
        </button>
        <span className={styles.pagePill} aria-current="page">
          Page {pageNumber}
        </span>
        <button
          type="button"
          onClick={onNext}
          disabled={loading || !pagination.hasNextPage}
          aria-label="Next search page"
        >
          Next →
        </button>
      </div>
    </nav>
  );
}
