"use client";

import type {
  DeadlineStatusFilter,
  FacetBucket,
  FacetSummary,
  SearchFiltersState,
} from "@/lib/searchApi";
import styles from "./SearchFacets.module.css";

type ArrayFacetKey =
  | "types"
  | "categories"
  | "courseCategories"
  | "educationLevels"
  | "genders"
  | "states"
  | "regions";

const AMOUNT_PRESETS: Array<{
  label: string;
  bucketKey: string;
  min: string;
  max: string;
}> = [
  { label: "Up to ₹25,000", bucketKey: "0 - 25,000", min: "0", max: "25000" },
  {
    label: "₹25,000 – ₹1L",
    bucketKey: "25,000 - 1,00,000",
    min: "25000",
    max: "100000",
  },
  {
    label: "₹1L – ₹5L",
    bucketKey: "1,00,000 - 5,00,000",
    min: "100000",
    max: "500000",
  },
  { label: "₹5L+", bucketKey: "500000+", min: "500000", max: "" },
];

function FacetCheckboxGroup({
  title,
  buckets,
  selected,
  onToggle,
  capitalize = true,
  defaultOpen = true,
}: {
  title: string;
  buckets: FacetBucket[];
  selected: string[];
  onToggle: (value: string) => void;
  capitalize?: boolean;
  defaultOpen?: boolean;
}) {
  if (!buckets.length) return null;

  return (
    <details className={styles.group} open={defaultOpen || selected.length > 0}>
      <summary className={styles.legend}>
        <span>{title}</span>
        {selected.length > 0 && (
          <span className={styles.activeCount}>{selected.length}</span>
        )}
      </summary>
      <div className={styles.options}>
        {buckets.map((bucket) => {
          const checked = selected.some(
            (item) => item.toLowerCase() === bucket.value.toLowerCase(),
          );
          return (
            <label
              key={`${title}-${bucket.value}`}
              className={`${styles.option} ${checked ? styles.optionChecked : ""}`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(bucket.value)}
              />
              <span
                className={`${styles.optionLabel} ${
                  capitalize ? styles.capitalize : ""
                }`}
              >
                {bucket.value === "madhaya pradesh"
                  ? "Madhya Pradesh"
                  : bucket.value}
              </span>
              <span className={styles.count}>{bucket.count}</span>
            </label>
          );
        })}
      </div>
    </details>
  );
}

export default function SearchFacets({
  facets,
  filters,
  isSignedIn,
  onToggleFacet,
  onUpdateFilters,
  onClearAll,
}: {
  facets?: FacetSummary;
  filters: SearchFiltersState;
  isSignedIn: boolean;
  onToggleFacet: (key: ArrayFacetKey, value: string) => void;
  onUpdateFilters: (
    updater: (prev: SearchFiltersState) => SearchFiltersState,
  ) => void;
  onClearAll: () => void;
}) {
  const bucketCounts = new Map(
    (facets?.amountRange ?? []).map((b) => [b.value, b.count]),
  );

  return (
    <aside className={styles.panel} aria-labelledby="facet-sidebar-title">
      <div className={styles.header}>
        <h2 id="facet-sidebar-title">Refine results</h2>
        <button type="button" className={styles.resetLink} onClick={onClearAll}>
          Reset all
        </button>
      </div>

      {isSignedIn && (
        <label className={styles.scopeToggle}>
          <input
            type="checkbox"
            checked={filters.scope === "saved"}
            onChange={(event) =>
              onUpdateFilters((prev) => ({
                ...prev,
                scope: event.target.checked ? "saved" : "public",
              }))
            }
          />
          <span>Saved scholarships only</span>
        </label>
      )}

      <div className={styles.sectionBlock}>
        <label className={styles.blockTitle} htmlFor="facet-deadline-status">
          Deadline status
        </label>
        <select
          id="facet-deadline-status"
          className={styles.selectInput}
          value={filters.status}
          onChange={(event) =>
            onUpdateFilters((prev) => ({
              ...prev,
              status: event.target.value as DeadlineStatusFilter,
            }))
          }
        >
          <option value="all">All deadlines</option>
          <option value="active">Open / Active</option>
          <option value="closing_soon">Closing within 30 days</option>
          <option value="expired">Past deadline</option>
        </select>

        <div className={styles.dateStack}>
          <label className={styles.fieldLabel}>
            <span>From date</span>
            <input
              type="date"
              value={filters.deadlineFrom}
              onChange={(event) =>
                onUpdateFilters((prev) => ({
                  ...prev,
                  deadlineFrom: event.target.value,
                }))
              }
            />
          </label>
          <label className={styles.fieldLabel}>
            <span>To date</span>
            <input
              type="date"
              value={filters.deadlineTo}
              onChange={(event) =>
                onUpdateFilters((prev) => ({
                  ...prev,
                  deadlineTo: event.target.value,
                }))
              }
            />
          </label>
        </div>
      </div>

      <div className={styles.sectionBlock}>
        <span className={styles.blockTitle}>Award amount (₹)</span>
        <div className={styles.amountGrid}>
          <label className={styles.fieldLabel}>
            <span>Min ₹</span>
            <input
              type="number"
              min="0"
              placeholder="0"
              value={filters.minAmount}
              onChange={(event) =>
                onUpdateFilters((prev) => ({
                  ...prev,
                  minAmount: event.target.value,
                }))
              }
            />
          </label>
          <label className={styles.fieldLabel}>
            <span>Max ₹</span>
            <input
              type="number"
              min="0"
              placeholder="Any"
              value={filters.maxAmount}
              onChange={(event) =>
                onUpdateFilters((prev) => ({
                  ...prev,
                  maxAmount: event.target.value,
                }))
              }
            />
          </label>
        </div>

        <div className={styles.presetGrid}>
          {AMOUNT_PRESETS.map((preset) => {
            const isSelected =
              filters.minAmount === preset.min &&
              filters.maxAmount === preset.max;
            const count = bucketCounts.get(preset.bucketKey);
            return (
              <button
                key={preset.bucketKey}
                type="button"
                aria-pressed={isSelected}
                className={`${styles.presetPill} ${
                  isSelected ? styles.presetActive : ""
                }`}
                onClick={() =>
                  onUpdateFilters((prev) =>
                    isSelected
                      ? { ...prev, minAmount: "", maxAmount: "" }
                      : {
                          ...prev,
                          minAmount: preset.min,
                          maxAmount: preset.max,
                        },
                  )
                }
              >
                <span>{preset.label}</span>
                {typeof count === "number" && (
                  <span className={styles.presetCount}>{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {facets && (
        <div className={styles.groups}>
          <FacetCheckboxGroup
            title="Scholarship type"
            buckets={facets.type}
            selected={filters.types}
            onToggle={(value) => onToggleFacet("types", value)}
            defaultOpen
          />
          <FacetCheckboxGroup
            title="Category"
            buckets={facets.category}
            selected={filters.categories}
            onToggle={(value) => onToggleFacet("categories", value)}
            capitalize={false}
            defaultOpen
          />
          <FacetCheckboxGroup
            title="Course / department"
            buckets={facets.courseCategory}
            selected={filters.courseCategories}
            onToggle={(value) => onToggleFacet("courseCategories", value)}
            defaultOpen
          />
          <FacetCheckboxGroup
            title="Education level"
            buckets={facets.education}
            selected={filters.educationLevels}
            onToggle={(value) => onToggleFacet("educationLevels", value)}
            defaultOpen={false}
          />
          <FacetCheckboxGroup
            title="Gender"
            buckets={facets.gender}
            selected={filters.genders}
            onToggle={(value) => onToggleFacet("genders", value)}
            defaultOpen={false}
          />
          <FacetCheckboxGroup
            title="State"
            buckets={facets.state}
            selected={filters.states}
            onToggle={(value) => onToggleFacet("states", value)}
            defaultOpen={false}
          />
        </div>
      )}
    </aside>
  );
}
