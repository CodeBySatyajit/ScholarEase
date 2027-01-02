"use client";

import { useRouter } from "next/navigation";
import type { PaginationInfo } from "@/lib/api";
import styles from "./PaginationControls.module.css";

const pageSizeOptions = [10, 20, 50, 100];
type PageItem = number | "ellipsis";

function getPageItems(currentPage: number, totalPages: number): PageItem[] {
  if (totalPages === 0) return [];

  const pages = new Set([1, totalPages]);
  for (let candidate = currentPage - 1; candidate <= currentPage + 1; candidate += 1) {
    if (candidate > 1 && candidate < totalPages) {
      pages.add(candidate);
    }
  }

  const items: PageItem[] = [];
  let previousPage = 0;
  for (const page of [...pages].sort((left, right) => left - right)) {
    if (previousPage && page - previousPage > 1) {
      items.push("ellipsis");
    }
    items.push(page);
    previousPage = page;
  }
  return items;
}

export default function PaginationControls({
  pagination,
  onNavigate,
  basePath,
  queryParams = {},
  loading = false,
}: {
  pagination: PaginationInfo;
  onNavigate?: (page: number, pageSize: number) => void;
  basePath?: string;
  queryParams?: Record<string, string>;
  loading?: boolean;
}) {
  const router = useRouter();
  const { currentPage, pageSize, totalPages, totalRecords } = pagination;
  const firstRecord = totalRecords === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastRecord = Math.min(currentPage * pageSize, totalRecords);

  function navigate(page: number, nextPageSize = pageSize) {
    if (
      (page === currentPage && nextPageSize === pageSize) ||
      page < 1 ||
      (totalPages > 0 && page > totalPages)
    ) {
      return;
    }
    if (onNavigate) {
      onNavigate(page, nextPageSize);
      return;
    }
    if (!basePath) return;

    const query = new URLSearchParams(queryParams);
    query.delete("page");
    query.set("limit", String(nextPageSize));
    if (page > 1) query.set("page", String(page));
    const search = query.toString();
    router.push(search ? `${basePath}?${search}` : basePath, { scroll: false });
  }

  return (
    <nav
      className={styles.pagination}
      aria-label="Pagination"
      aria-busy={loading}
    >
      <div className={styles.summary}>
        <span>
          Showing {firstRecord}–{lastRecord} of {totalRecords.toLocaleString()} records
        </span>
        <label>
          <span>Rows per page</span>
          <select
            value={pageSize}
            onChange={(event) => navigate(1, Number(event.target.value))}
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
          onClick={() => navigate(1)}
          disabled={currentPage <= 1}
          aria-label="First page"
        >
          First
        </button>
        <button
          type="button"
          onClick={() => navigate(currentPage - 1)}
          disabled={!pagination.hasPreviousPage}
          aria-label="Previous page"
        >
          Previous
        </button>

        <div className={styles.pages}>
          {getPageItems(currentPage, totalPages).map((item, index) =>
            item === "ellipsis" ? (
              <span className={styles.ellipsis} key={`ellipsis-${index}`} aria-hidden="true">
                …
              </span>
            ) : item === currentPage ? (
              <span
                className={`${styles.page} ${styles.current}`}
                key={item}
                aria-current="page"
                aria-label={`Page ${item}`}
              >
                {item}
              </span>
            ) : (
              <button
                className={styles.page}
                type="button"
                key={item}
                onClick={() => navigate(item)}
                aria-label={`Page ${item}`}
              >
                {item}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate(currentPage + 1)}
          disabled={!pagination.hasNextPage}
          aria-label="Next page"
        >
          Next
        </button>
        <button
          type="button"
          onClick={() => navigate(totalPages)}
          disabled={totalPages === 0 || currentPage >= totalPages}
          aria-label="Last page"
        >
          Last
        </button>
      </div>
    </nav>
  );
}
