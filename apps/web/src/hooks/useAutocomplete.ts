"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchSearchSuggestions,
  type AutocompleteSuggestion,
  type SearchFiltersState,
} from "@/lib/searchApi";

export interface UseAutocompleteOptions {
  query: string;
  filters?: Partial<SearchFiltersState>;
  enabled?: boolean;
  debounceMs?: number;
  minChars?: number;
  limit?: number;
}

export function useAutocomplete({
  query,
  filters,
  enabled = true,
  debounceMs = 250,
  minChars = 2,
  limit = 6,
}: UseAutocompleteOptions) {
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [popularMatches, setPopularMatches] = useState<string[]>([]);
  const [recentMatches, setRecentMatches] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFetchedKeyRef = useRef<string>("");
  const seqRef = useRef(0);

  const trimmed = query.trim();
  const isEligible = enabled && trimmed.length >= minChars;
  const filterKey = JSON.stringify(filters ?? {});

  const close = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  const cancelPending = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => {
    if (!isEligible) {
      cancelPending();
      lastFetchedKeyRef.current = "";
      return;
    }

    const requestKey = `${trimmed.toLowerCase()}::${filterKey}::${limit}`;
    if (requestKey === lastFetchedKeyRef.current) {
      return;
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestSeq = ++seqRef.current;

      setLoading(true);
      fetchSearchSuggestions(trimmed, filters, limit, controller.signal)
        .then((res) => {
          if (controller.signal.aborted || seqRef.current !== requestSeq) return;
          lastFetchedKeyRef.current = requestKey;
          setSuggestions(res.suggestions);
          setPopularMatches(res.popularMatches);
          setRecentMatches(res.recentMatches);
          setActiveIndex(-1);
          setOpen(true);
        })
        .catch(() => {
          if (controller.signal.aborted || seqRef.current !== requestSeq) return;
          setSuggestions([]);
        })
        .finally(() => {
          if (!controller.signal.aborted && seqRef.current === requestSeq) {
            setLoading(false);
          }
        });
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, isEligible, filterKey, debounceMs, limit, cancelPending]);

  useEffect(() => {
    return () => {
      cancelPending();
    };
  }, [cancelPending]);

  const visibleSuggestions = useMemo(
    () => (isEligible ? suggestions : []),
    [isEligible, suggestions],
  );
  const visiblePopular = useMemo(
    () => (isEligible ? popularMatches : []),
    [isEligible, popularMatches],
  );
  const visibleRecent = useMemo(
    () => (isEligible ? recentMatches : []),
    [isEligible, recentMatches],
  );
  const visibleLoading = isEligible && loading;
  const visibleOpen = isEligible && open;
  const visibleActiveIndex = isEligible ? activeIndex : -1;

  const handleKeyDown = useCallback(
    (
      event: React.KeyboardEvent<HTMLInputElement>,
      onSelectSuggestion: (suggestion: AutocompleteSuggestion) => void,
      onSubmitQuery: () => void,
    ) => {
      if (!visibleOpen || visibleSuggestions.length === 0) {
        if (event.key === "Escape") {
          close();
        } else if (event.key === "Enter") {
          event.preventDefault();
          close();
          onSubmitQuery();
        }
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) =>
          prev + 1 >= visibleSuggestions.length ? 0 : prev + 1,
        );
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) =>
          prev <= 0 ? visibleSuggestions.length - 1 : prev - 1,
        );
      } else if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (visibleActiveIndex >= 0 && visibleSuggestions[visibleActiveIndex]) {
          const picked = visibleSuggestions[visibleActiveIndex];
          close();
          onSelectSuggestion(picked);
        } else {
          close();
          onSubmitQuery();
        }
      }
    },
    [visibleOpen, visibleSuggestions, visibleActiveIndex, close],
  );

  return {
    suggestions: visibleSuggestions,
    popularMatches: visiblePopular,
    recentMatches: visibleRecent,
    loading: visibleLoading,
    open: visibleOpen,
    setOpen,
    activeIndex: visibleActiveIndex,
    setActiveIndex,
    close,
    handleKeyDown,
  };
}
