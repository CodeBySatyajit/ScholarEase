"use client";

import type {
  SearchFiltersState,
  SearchSortBy,
  SortOrder,
} from "@/lib/searchApi";
import styles from "./SearchFilters.module.css";

interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export default function SearchFilters({
  query,
  filters,
  sortBy,
  sortOrder,
  onClearQuery,
  onUpdateFilters,
  onToggleFacet,
  onSortChange,
  onClearAll,
}: {
  query: string;
  filters: SearchFiltersState;
  sortBy: SearchSortBy;
  sortOrder: SortOrder;
  onClearQuery: () => void;
  onUpdateFilters: (
    updater: (prev: SearchFiltersState) => SearchFiltersState,
  ) => void;
  onToggleFacet: (
    key:
      | "types"
      | "categories"
      | "courseCategories"
      | "educationLevels"
      | "genders"
      | "states"
      | "regions",
    value: string,
  ) => void;
  onSortChange: (nextSortBy: SearchSortBy, nextOrder: SortOrder) => void;
  onClearAll: () => void;
}) {
  const chips: FilterChip[] = [];

  if (query.trim()) {
    chips.push({
      key: "query",
      label: `Search: "${query.trim()}"`,
      onRemove: onClearQuery,
    });
  }

  const arrayMappings: Array<{
    key:
      | "types"
      | "categories"
      | "courseCategories"
      | "educationLevels"
      | "genders"
      | "states"
      | "regions";
    prefix: string;
  }> = [
    { key: "types", prefix: "Type" },
    { key: "categories", prefix: "Category" },
    { key: "courseCategories", prefix: "Course" },
    { key: "educationLevels", prefix: "Education" },
    { key: "genders", prefix: "Gender" },
    { key: "states", prefix: "State" },
    { key: "regions", prefix: "Region" },
  ];

  for (const mapping of arrayMappings) {
    for (const val of filters[mapping.key]) {
      chips.push({
        key: `${mapping.key}:${val}`,
        label: `${mapping.prefix}: ${val}`,
        onRemove: () => onToggleFacet(mapping.key, val),
      });
    }
  }

  if (filters.status !== "all") {
    chips.push({
      key: "status",
      label: `Deadline: ${filters.status.replace("_", " ")}`,
      onRemove: () => onUpdateFilters((prev) => ({ ...prev, status: "all" })),
    });
  }
  if (filters.scope === "saved") {
    chips.push({
      key: "scope",
      label: "Saved only",
      onRemove: () => onUpdateFilters((prev) => ({ ...prev, scope: "public" })),
    });
  }
  if (filters.minAmount) {
    chips.push({
      key: "minAmount",
      label: `Min ₹${Number(filters.minAmount).toLocaleString("en-IN")}`,
      onRemove: () => onUpdateFilters((prev) => ({ ...prev, minAmount: "" })),
    });
  }
  if (filters.maxAmount) {
    chips.push({
      key: "maxAmount",
      label: `Max ₹${Number(filters.maxAmount).toLocaleString("en-IN")}`,
      onRemove: () => onUpdateFilters((prev) => ({ ...prev, maxAmount: "" })),
    });
  }
  if (filters.deadlineFrom) {
    chips.push({
      key: "deadlineFrom",
      label: `From ${filters.deadlineFrom}`,
      onRemove: () =>
        onUpdateFilters((prev) => ({ ...prev, deadlineFrom: "" })),
    });
  }
  if (filters.deadlineTo) {
    chips.push({
      key: "deadlineTo",
      label: `Until ${filters.deadlineTo}`,
      onRemove: () => onUpdateFilters((prev) => ({ ...prev, deadlineTo: "" })),
    });
  }

  return (
    <div className={styles.bar}>
      <div className={styles.chipsArea}>
        {chips.length > 0 ? (
          <>
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className={styles.chip}
                onClick={chip.onRemove}
                aria-label={`Remove filter ${chip.label}`}
              >
                <span>{chip.label}</span>
                <span aria-hidden="true">×</span>
              </button>
            ))}
            <button
              type="button"
              className={styles.clearAll}
              onClick={onClearAll}
            >
              Clear all
            </button>
          </>
        ) : (
          <span className={styles.noChips}>Showing all matching scholarships</span>
        )}
      </div>

      <div className={styles.sortControls}>
        <label>
          <span>Sort</span>
          <select
            aria-label="Sort results by"
            value={sortBy}
            onChange={(event) => {
              const nextSort = event.target.value as SearchSortBy;
              const defaultOrder: SortOrder =
                nextSort === "oldest" ||
                nextSort === "alphabetical" ||
                nextSort === "deadline"
                  ? "asc"
                  : "desc";
              onSortChange(nextSort, defaultOrder);
            }}
          >
            <option value="relevance">Relevance</option>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="alphabetical">Alphabetical (A–Z)</option>
            <option value="deadline">Deadline</option>
            <option value="amount">Amount</option>
          </select>
        </label>

        {sortBy !== "relevance" && sortBy !== "newest" && sortBy !== "oldest" && (
          <label>
            <span>Order</span>
            <select
              aria-label="Sort direction"
              value={sortOrder}
              onChange={(event) =>
                onSortChange(sortBy, event.target.value as SortOrder)
              }
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
