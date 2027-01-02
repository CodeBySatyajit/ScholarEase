"use client";

import { useCallback, useState } from "react";
import type { CursorPaginationMeta } from "@/lib/searchApi";

export function useSearchPagination(initialPagination: CursorPaginationMeta) {
  const [pagination, setPagination] =
    useState<CursorPaginationMeta>(initialPagination);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(initialPagination.pageSize || 20);

  const resetPagination = useCallback((nextPageSize?: number) => {
    setPageNumber(1);
    if (nextPageSize) {
      setPageSize(nextPageSize);
    }
  }, []);

  const stepForward = useCallback(() => {
    if (!pagination.hasNextPage || !pagination.nextCursor) return null;
    setPageNumber((prev) => prev + 1);
    return {
      cursor: pagination.nextCursor,
      direction: "next" as const,
    };
  }, [pagination.hasNextPage, pagination.nextCursor]);

  const stepBackward = useCallback(() => {
    if (!pagination.hasPreviousPage || !pagination.previousCursor) return null;
    setPageNumber((prev) => Math.max(1, prev - 1));
    return {
      cursor: pagination.previousCursor,
      direction: "previous" as const,
    };
  }, [pagination.hasPreviousPage, pagination.previousCursor]);

  return {
    pagination,
    setPagination,
    pageNumber,
    pageSize,
    setPageSize,
    resetPagination,
    stepForward,
    stepBackward,
  };
}
