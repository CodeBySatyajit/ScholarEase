"use client";

import type { PaginationInfo } from "@/lib/api";
import styles from "./PaginationControls.module.css";

const pageSizeOptions = [10, 20, 50, 100];

export default function CursorPaginationControls({
  pagination,
  onNavigate,
  loading = false,
}: {
  pagination: PaginationInfo;
  onNavigate: (direction: "next" | "previous", pageSize: number) => void;
  loading?: boolean;
}) {
  const { currentPage, pageSize, totalPages, totalRecords } = pagination;
  const firstRecord = totalRecords === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastRecord = Math.min(currentPage * pageSize, totalRecords);

  return (
    <nav
      className={styles.pagination}
      aria-label="Story pages"
      aria-busy={loading}
    >
      <div className={styles.summary}>
        <span>
          Showing {firstRecord}–{lastRecord} of {totalRecords.toLocaleString()} records
          {" · "}Page {currentPage} of {totalPages}
        </span>
        <label>
          <span>Rows per page</span>
          <select
            value={pageSize}
            onChange={(event) => onNavigate("next", Number(event.target.value))}
          >
            {pageSizeOptions.map((option) => (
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
          onClick={() => onNavigate("previous", pageSize)}
          disabled={loading || !pagination.hasPreviousPage}
          aria-label="Previous page"
        >
          Previous
        </button>
        <button
          type="button"
          onClick={() => onNavigate("next", pageSize)}
          disabled={loading || !pagination.hasNextPage}
          aria-label="Next page"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
