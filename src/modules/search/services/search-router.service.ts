import { getSearchConfig } from "../config/search.config";
import type { ResolvedSearchMode, SearchMode } from "../types/search.types";
import {
  containsIdentifierOrEmail,
  isQuotedPhraseQuery,
  tokenizeSearchQuery,
} from "../utils/normalization";

export interface SearchRoutingDecision {
  resolvedMode: ResolvedSearchMode;
  reason: string;
  allowFuzzyFallback: boolean;
}

const NATURAL_LANGUAGE_CUES = new Set([
  "for",
  "with",
  "from",
  "without",
  "under",
  "above",
  "below",
  "help",
  "financial",
  "aid",
  "support",
  "funding",
  "waiver",
  "students",
  "student",
  "studying",
  "pursuing",
  "looking",
  "find",
  "best",
  "eligible",
  "eligibility",
  "low",
  "income",
  "family",
  "women",
  "girls",
  "abroad",
  "how",
  "which",
  "what",
]);

/**
 * Intelligent search router: avoids calling expensive embedding + vector pipelines
 * for filter-only browsing, exact IDs/URLs, quoted phrases, and short keyword queries.
 */
export function decideSearchStrategy(
  q: string,
  requestedMode: SearchMode,
): SearchRoutingDecision {
  const { query } = getSearchConfig();

  if (!q) {
    return {
      resolvedMode: "keyword",
      reason: "Filter-only browse uses Atlas Search without embedding generation.",
      allowFuzzyFallback: false,
    };
  }

  if (requestedMode !== "auto") {
    return {
      resolvedMode: requestedMode,
      reason: `Explicit search mode "${requestedMode}" requested.`,
      allowFuzzyFallback: requestedMode === "fuzzy",
    };
  }

  if (containsIdentifierOrEmail(q)) {
    return {
      resolvedMode: "keyword",
      reason: "Identifier, URL, or code query routed to exact keyword search.",
      allowFuzzyFallback: false,
    };
  }

  if (isQuotedPhraseQuery(q)) {
    return {
      resolvedMode: "keyword",
      reason: "Quoted phrase query routed to strict phrase keyword search.",
      allowFuzzyFallback: false,
    };
  }

  const tokens = tokenizeSearchQuery(q.toLowerCase());
  const hasNaturalLanguageCue = tokens.some((token) =>
    NATURAL_LANGUAGE_CUES.has(token),
  );
  const looksLikeQuestion = q.includes("?");

  if (
    tokens.length >= query.naturalLanguageMinWords ||
    looksLikeQuestion ||
    (tokens.length >= 3 && hasNaturalLanguageCue)
  ) {
    return {
      resolvedMode: "hybrid",
      reason:
        "Natural-language query routed to hybrid keyword + vector rank fusion.",
      allowFuzzyFallback: false,
    };
  }

  return {
    resolvedMode: "keyword",
    reason:
      "Standard keyword query uses full-text Atlas Search with fuzzy auto-recovery.",
    allowFuzzyFallback: true,
  };
}
