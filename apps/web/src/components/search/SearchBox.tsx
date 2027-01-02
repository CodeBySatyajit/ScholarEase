"use client";

import { useId, useRef } from "react";
import type {
  AutocompleteSuggestion,
  PopularQueryItem,
  RecentQueryItem,
  SearchFiltersState,
} from "@/lib/searchApi";
import { useAutocomplete } from "@/hooks/useAutocomplete";
import SearchSuggestions from "./SearchSuggestions";
import styles from "./SearchBox.module.css";

export default function SearchBox({
  value,
  filters,
  loading,
  popularSearches = [],
  recentSearches = [],
  onChange,
  onSubmit,
  onClear,
}: {
  value: string;
  filters: SearchFiltersState;
  loading: boolean;
  popularSearches?: PopularQueryItem[];
  recentSearches?: RecentQueryItem[];
  onChange: (nextValue: string) => void;
  onSubmit: (overrideQuery?: string) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const {
    suggestions,
    popularMatches,
    recentMatches,
    loading: suggesting,
    open,
    setOpen,
    activeIndex,
    setActiveIndex,
    close,
    handleKeyDown,
  } = useAutocomplete({
    query: value,
    filters,
    debounceMs: 250,
    minChars: 2,
    limit: 6,
  });

  function selectSuggestion(suggestion: AutocompleteSuggestion) {
    onChange(suggestion.title);
    onSubmit(suggestion.title);
  }

  function selectQuickQuery(text: string) {
    close();
    onChange(text);
    onSubmit(text);
  }

  const showQuickBar =
    !value.trim() &&
    (recentSearches.length > 0 || popularSearches.length > 0);

  return (
    <section className={styles.searchBarSection} aria-label="Scholarship search">
      <div className={styles.inputRow}>
        <div className={styles.comboboxWrap}>
          <span className={styles.searchIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <circle
                cx="11"
                cy="11"
                r="7"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="m16.5 16.5 4 4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </span>

          <input
            ref={inputRef}
            type="search"
            className={styles.input}
            value={value}
            maxLength={200}
            placeholder="Search scholarships by name, eligibility, stream, state, or ask naturally..."
            aria-label="Search scholarships"
            role="combobox"
            aria-expanded={open && value.trim().length >= 2}
            aria-controls={listboxId}
            aria-activedescendant={
              activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
            }
            aria-autocomplete="list"
            onFocus={() => {
              if (value.trim().length >= 2 && suggestions.length > 0) {
                setOpen(true);
              }
            }}
            onBlur={() => {
              setTimeout(() => close(), 120);
            }}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) =>
              handleKeyDown(event, selectSuggestion, () => onSubmit())
            }
          />

          {(loading || suggesting) && (
            <span
              className={styles.spinner}
              role="status"
              aria-label="Searching"
            />
          )}

          {value && (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={() => {
                close();
                onClear();
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
            >
              ×
            </button>
          )}

          <SearchSuggestions
            id={listboxId}
            open={open}
            loading={suggesting}
            query={value}
            suggestions={suggestions}
            popularMatches={popularMatches}
            recentMatches={recentMatches}
            activeIndex={activeIndex}
            onHoverIndex={setActiveIndex}
            onSelectSuggestion={selectSuggestion}
            onSelectQueryText={selectQuickQuery}
          />
        </div>

        <button
          type="button"
          className={styles.submitBtn}
          onClick={() => {
            close();
            onSubmit();
          }}
        >
          Search
        </button>
      </div>

      {showQuickBar && (
        <div className={styles.quickSuggestions}>
          {recentSearches.length > 0 && (
            <div className={styles.quickGroup}>
              <span className={styles.quickTitle}>Recent searches:</span>
              {recentSearches.slice(0, 4).map((item) => (
                <button
                  key={`rec-${item.query}`}
                  type="button"
                  className={styles.quickTag}
                  onClick={() => selectQuickQuery(item.query)}
                >
                  {item.query}
                </button>
              ))}
            </div>
          )}
          {popularSearches.length > 0 && (
            <div className={styles.quickGroup}>
              <span className={styles.quickTitle}>Popular:</span>
              {popularSearches.slice(0, 4).map((item) => (
                <button
                  key={`pop-${item.query}`}
                  type="button"
                  className={styles.quickTag}
                  onClick={() => selectQuickQuery(item.query)}
                >
                  {item.query}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
