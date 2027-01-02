"use client";

import type {
  AutocompleteSuggestion,
  HighlightSegment,
} from "@/lib/searchApi";
import styles from "./SearchSuggestions.module.css";

function renderHighlightedSegments(
  segments: HighlightSegment[],
  fallbackText: string,
) {
  if (!segments.length) return fallbackText;
  return segments.map((seg, index) =>
    seg.type === "hit" ? (
      <mark key={`${index}-${seg.value}`} className={styles.hit}>
        {seg.value}
      </mark>
    ) : (
      <span key={`${index}-${seg.value}`}>{seg.value}</span>
    ),
  );
}

export default function SearchSuggestions({
  id,
  open,
  loading,
  query,
  suggestions,
  popularMatches,
  recentMatches,
  activeIndex,
  onHoverIndex,
  onSelectSuggestion,
  onSelectQueryText,
}: {
  id: string;
  open: boolean;
  loading: boolean;
  query: string;
  suggestions: AutocompleteSuggestion[];
  popularMatches: string[];
  recentMatches: string[];
  activeIndex: number;
  onHoverIndex: (index: number) => void;
  onSelectSuggestion: (suggestion: AutocompleteSuggestion) => void;
  onSelectQueryText: (text: string) => void;
}) {
  const hasQuickMatches =
    recentMatches.length > 0 || popularMatches.length > 0;

  if (!open || query.trim().length < 2) {
    return null;
  }

  return (
    <div
      id={id}
      className={styles.dropdown}
      role="listbox"
      aria-label="Scholarship search suggestions"
    >
      {loading && suggestions.length === 0 ? (
        <div className={styles.status} role="status">
          Finding suggestions...
        </div>
      ) : suggestions.length === 0 ? (
        <div className={styles.status}>
          No instant title matches for &ldquo;{query.trim()}&rdquo; — press Enter to run full search.
        </div>
      ) : (
        <ul className={styles.list}>
          {suggestions.map((item, index) => {
            const isActive = index === activeIndex;
            return (
              <li
                key={item.id}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={isActive}
                className={`${styles.item} ${isActive ? styles.active : ""}`}
                onMouseEnter={() => onHoverIndex(index)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onSelectSuggestion(item);
                }}
              >
                <div className={styles.itemTitle}>
                  {renderHighlightedSegments(item.highlights, item.title)}
                </div>
                <div className={styles.itemMeta}>
                  <span className={styles.badge}>{item.type}</span>
                  {item.category && <span>{item.category}</span>}
                  {item.state && item.state !== "all" && (
                    <span className={styles.capitalize}>{item.state}</span>
                  )}
                  <span className={styles.amount}>
                    ₹{Number(item.amount || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {hasQuickMatches && (
        <div className={styles.quickFooter}>
          {recentMatches.length > 0 && (
            <div className={styles.quickGroup}>
              <span className={styles.quickLabel}>Recent</span>
              {recentMatches.map((text) => (
                <button
                  key={`recent-${text}`}
                  type="button"
                  className={styles.quickChip}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onSelectQueryText(text);
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
          )}
          {popularMatches.length > 0 && (
            <div className={styles.quickGroup}>
              <span className={styles.quickLabel}>Popular</span>
              {popularMatches.map((text) => (
                <button
                  key={`popular-${text}`}
                  type="button"
                  className={styles.quickChip}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onSelectQueryText(text);
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
