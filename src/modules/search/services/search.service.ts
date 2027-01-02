import { getSearchConfig } from "../config/search.config";
import type { HybridWeights } from "../builders/hybrid-search.builder";
import { SearchRepository } from "../repositories/search.repository";
import {
  createEmbeddingProvider,
  type EmbeddingProvider,
} from "./embedding.service";
import { decideSearchStrategy } from "./search-router.service";
import type {
  AutocompleteSuggestion,
  CursorPaginationMeta,
  FacetSummary,
  IndexHealthReport,
  ResolvedSearchMode,
  ScholarshipSearchItem,
  SearchActorContext,
  SearchFilters,
  SearchQueryInput,
  SearchResponsePayload,
} from "../types/search.types";
import {
  computeSearchContextHash,
  decodeAndVerifySearchCursor,
  encodeSearchCursor,
  type HybridCandidateCursorPayload,
  type SearchSequenceCursorPayload,
} from "../utils/cursor";
import {
  SearchForbiddenError,
  SearchUnauthorizedError,
  SearchValidationError,
} from "../utils/errors";
import {
  containsIdentifierOrEmail,
  isSensitiveOrIdentifierToken,
  tokenizeSearchQuery,
} from "../utils/normalization";
import type { SearchHighlight } from "../types/search.types";

const searchResponseCache = new Map<
  string,
  { expiresAt: number; payload: SearchResponsePayload }
>();
const inFlightSearches = new Map<string, Promise<SearchResponsePayload>>();
const suggestionsCache = new Map<
  string,
  {
    expiresAt: number;
    payload: {
      suggestions: AutocompleteSuggestion[];
      popularMatches: string[];
      recentMatches: string[];
    };
  }
>();
const SEARCH_RESULT_CACHE_TTL_MS = 5_000;
const SUGGESTIONS_CACHE_TTL_MS = 10_000;
const SEARCH_RESULT_CACHE_MAX_ENTRIES = 200;

export function clearSearchResultCache(): void {
  searchResponseCache.clear();
  suggestionsCache.clear();
}

function buildInProcessHighlights(
  item: ScholarshipSearchItem,
  q: string,
): SearchHighlight[] | undefined {
  const tokens = tokenizeSearchQuery(q.toLowerCase()).filter((t) => t.length >= 2);
  if (tokens.length === 0) return undefined;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const fields: Array<{ path: string; text?: string }> = [
    { path: "title", text: item.title },
    { path: "Eligibility", text: item.Eligibility },
    { path: "About", text: item.About },
  ];

  const highlights: SearchHighlight[] = [];
  for (const field of fields) {
    if (!field.text) continue;
    const parts = field.text.split(regex);
    if (parts.length <= 1) continue;
    const texts = parts
      .filter((part) => part.length > 0)
      .map((part) => ({
        value: part,
        type: (tokens.includes(part.toLowerCase()) ? "hit" : "text") as
          | "hit"
          | "text",
      }));
    highlights.push({ path: field.path, texts });
  }
  return highlights.length > 0 ? highlights : undefined;
}

function compareHybridItems(
  a: ScholarshipSearchItem,
  b: ScholarshipSearchItem,
  sortBy: SearchQueryInput["sortBy"],
  sortOrder: NonNullable<SearchQueryInput["sortOrder"]>,
): number {
  const dir = sortOrder === "asc" ? 1 : -1;
  switch (sortBy) {
    case "newest": {
      const diff =
        new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();
      if (diff !== 0) return -diff;
      return b._id.localeCompare(a._id);
    }
    case "oldest": {
      const diff =
        new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();
      if (diff !== 0) return diff;
      return a._id.localeCompare(b._id);
    }
    case "alphabetical": {
      const cmp = a.title.toLowerCase().localeCompare(b.title.toLowerCase());
      if (cmp !== 0) return cmp * dir;
      return a._id.localeCompare(b._id) * dir;
    }
    case "deadline": {
      const diff =
        new Date(a.Deadline || 0).getTime() - new Date(b.Deadline || 0).getTime();
      if (diff !== 0) return diff * dir;
      return a._id.localeCompare(b._id) * dir;
    }
    case "amount": {
      if (a.Amount !== b.Amount) return (a.Amount - b.Amount) * dir;
      return a._id.localeCompare(b._id) * dir;
    }
    case "relevance":
    default: {
      const diff = (b.score ?? 0) - (a.score ?? 0);
      if (diff !== 0) return diff;
      return a._id.localeCompare(b._id);
    }
  }
}

export class SearchService {
  constructor(
    private readonly repository = new SearchRepository(),
    private readonly embeddingProvider: EmbeddingProvider = createEmbeddingProvider(),
  ) {}

  private async enforceAuthorization(
    filters: SearchFilters,
    actorContext: SearchActorContext,
  ): Promise<SearchActorContext> {
    if (filters.scope === "admin" && actorContext.actorType !== "admin") {
      if (actorContext.actorType === "anonymous") {
        throw new SearchUnauthorizedError(
          "Please sign in as an administrator to use admin search scope.",
        );
      }
      throw new SearchForbiddenError(
        "Administrator access is required for admin search scope.",
      );
    }

    if (filters.scope === "saved") {
      if (actorContext.actorType !== "user" || !actorContext.actorId) {
        throw new SearchUnauthorizedError(
          "Please sign in as a student to search your saved scholarships.",
        );
      }
      const savedIds = await this.repository.getAuthorizedSavedIds(
        actorContext.actorId,
      );
      return {
        ...actorContext,
        savedScholarshipIds: savedIds,
      };
    }

    return actorContext;
  }

  private hasFuzzyEligibleTerms(q: string): boolean {
    const { fuzzy } = getSearchConfig();
    if (!q || containsIdentifierOrEmail(q)) return false;
    return tokenizeSearchQuery(q).some(
      (token) =>
        token.length >= fuzzy.minTermLength &&
        !isSensitiveOrIdentifierToken(token),
    );
  }

  async search(
    input: SearchQueryInput & { weights?: HybridWeights },
    rawActorContext: SearchActorContext,
  ): Promise<SearchResponsePayload> {
    const startedAt = performance.now();
    const config = getSearchConfig();
    const actorContext = await this.enforceAuthorization(
      input.filters,
      rawActorContext,
    );

    const routing = decideSearchStrategy(input.q, input.mode);
    const sortOrder = input.sortOrder ?? "desc";
    const isCacheablePublicQuery =
      !input.filters.scope || input.filters.scope === "public";
    const cacheKey = isCacheablePublicQuery
      ? JSON.stringify({
          q: input.q,
          mode: input.mode,
          filters: input.filters,
          sortBy: input.sortBy,
          sortOrder,
          limit: input.limit,
          cursor: input.cursor ?? null,
          direction: input.direction,
          includeFacets: input.includeFacets,
          includeHighlights: input.includeHighlights,
          weights: input.weights ?? null,
        })
      : null;

    if (cacheKey) {
      const cached = searchResponseCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return {
          ...cached.payload,
          meta: {
            ...cached.payload.meta,
            executionTimeMs: Math.round((performance.now() - startedAt) * 100) / 100,
          },
        };
      }
      if (cached) searchResponseCache.delete(cacheKey);

      const inFlight = inFlightSearches.get(cacheKey);
      if (inFlight) {
        const shared = await inFlight;
        return {
          ...shared,
          meta: {
            ...shared.meta,
            executionTimeMs: Math.round((performance.now() - startedAt) * 100) / 100,
          },
        };
      }
    }

    const executeUncached = async (): Promise<SearchResponsePayload> => {

    // Resolve saved scope shortcut without touching Atlas Search when user has 0 saved items
    if (
      input.filters.scope === "saved" &&
      (actorContext.savedScholarshipIds?.length ?? 0) === 0
    ) {
      return {
        success: true,
        query: input.q,
        requestedMode: input.mode,
        resolvedMode: routing.resolvedMode,
        results: [],
        pagination: {
          strategy:
            routing.resolvedMode === "semantic" || routing.resolvedMode === "hybrid"
              ? "hybrid_candidate_keyset"
              : "search_sequence_token",
          pageSize: input.limit,
          hasNextPage: false,
          hasPreviousPage: false,
          nextCursor: null,
          previousCursor: null,
          estimatedTotal: 0,
        },
        ...(input.includeFacets
          ? {
              facets: {
                type: [],
                category: [],
                courseCategory: [],
                education: [],
                gender: [],
                state: [],
                region: [],
                amountRange: [],
                deadlineStatus: [],
              },
            }
          : {}),
        meta: {
          executionTimeMs: Math.round((performance.now() - startedAt) * 100) / 100,
          sortBy: input.sortBy,
          sortOrder,
          usedFallback: false,
          strategyReason: "Saved scholarship scope is empty for the current user.",
        },
      };
    }

    const contextHash = computeSearchContextHash({
      q: input.q,
      resolvedMode: routing.resolvedMode,
      filters: input.filters,
      sortBy: input.sortBy,
      sortOrder,
      actorType: actorContext.actorType,
      actorId: input.filters.scope === "saved" ? actorContext.actorId : null,
    });

    const decodedCursor = input.cursor
      ? decodeAndVerifySearchCursor(input.cursor, contextHash, config.cursorSecret)
      : null;

    const facetsPromise = input.includeFacets
      ? this.repository.executeFacets({
          q: input.q,
          resolvedMode: routing.resolvedMode,
          filters: input.filters,
          actorContext,
        })
      : Promise.resolve(undefined);

    let results: ScholarshipSearchItem[] = [];
    let pagination: CursorPaginationMeta;
    let resolvedMode: ResolvedSearchMode = routing.resolvedMode;
    let usedFallback = false;
    let fallbackReason: string | undefined;
    let strategyReason = routing.reason;

    if (resolvedMode === "semantic" || resolvedMode === "hybrid") {
      if (
        decodedCursor &&
        decodedCursor.kind !== "hybrid_candidate_keyset"
      ) {
        throw new SearchValidationError(
          "Pagination cursor strategy does not match semantic/hybrid mode.",
        );
      }

      const queryVector = await this.embeddingProvider.embed(input.q);
      const candidateLimit = Math.min(
        config.pagination.hybridMaxCandidates,
        Math.max(input.limit * 5, 100),
      );

      let candidates =
        resolvedMode === "semantic"
          ? await this.repository.executeVectorSearch({
              queryVector,
              filters: input.filters,
              actorContext,
              candidateLimit,
              sortBy: input.sortBy,
              sortOrder,
            })
          : await this.repository.executeHybridSearch({
              q: input.q,
              queryVector,
              filters: input.filters,
              actorContext,
              candidateLimit,
              sortBy: input.sortBy,
              sortOrder,
              weights: input.weights,
            });

      // Ensure deterministic total ordering across the bounded candidate pool
      candidates = [...candidates].sort((a, b) =>
        compareHybridItems(a, b, input.sortBy, sortOrder),
      );

      const paginated = this.paginateHybridCandidates({
        candidates,
        limit: input.limit,
        direction: input.direction,
        cursor: decodedCursor as HybridCandidateCursorPayload | null,
        contextHash,
        secret: config.cursorSecret,
      });

      results = paginated.pageItems;
      pagination = paginated.pagination;

      if (input.includeHighlights && results.length > 0 && input.q) {
        results = results.map((item) => {
          const highlights = buildInProcessHighlights(item, input.q);
          return highlights ? { ...item, highlights } : item;
        });
      }
    } else {
      // Standard Atlas Search ($search + searchSequenceToken cursor pagination)
      let activeMode: ResolvedSearchMode = resolvedMode;
      let activeContextHash = contextHash;
      let sequenceToken: string | undefined;

      if (decodedCursor) {
        if (decodedCursor.kind !== "search_sequence_token") {
          throw new SearchValidationError(
            "Pagination cursor strategy does not match keyword/fuzzy search.",
          );
        }
        sequenceToken = decodedCursor.sequenceToken;
      }

      let rawRows = await this.repository.executeAtlasTextSearch({
        q: input.q,
        resolvedMode: activeMode,
        filters: input.filters,
        actorContext,
        sortBy: input.sortBy,
        sortOrder,
        limit: input.limit,
        sequenceToken,
        direction: input.direction,
        includeHighlights: input.includeHighlights,
      });

      // Auto-recover from 0 keyword results via controlled fuzzy matching (only on first page)
      if (
        rawRows.length === 0 &&
        !decodedCursor &&
        routing.allowFuzzyFallback &&
        this.hasFuzzyEligibleTerms(input.q)
      ) {
        activeMode = "fuzzy";
        usedFallback = true;
        fallbackReason = "No exact keyword matches; applied typo-tolerant fuzzy search.";
        strategyReason = fallbackReason;
        activeContextHash = computeSearchContextHash({
          q: input.q,
          resolvedMode: activeMode,
          filters: input.filters,
          sortBy: input.sortBy,
          sortOrder,
          actorType: actorContext.actorType,
          actorId: input.filters.scope === "saved" ? actorContext.actorId : null,
        });

        rawRows = await this.repository.executeAtlasTextSearch({
          q: input.q,
          resolvedMode: activeMode,
          filters: input.filters,
          actorContext,
          sortBy: input.sortBy,
          sortOrder,
          limit: input.limit,
          direction: "next",
          includeHighlights: input.includeHighlights,
        });

        // Prune low-confidence fuzzy noise when stronger matches exist
        if (rawRows.length > 1 && input.sortBy === "relevance") {
          const topScore = rawRows[0].score ?? 0;
          const threshold = topScore * config.fuzzy.fuzzyMinScoreRatio;
          if (topScore > 0) {
            rawRows = rawRows.filter((row) => (row.score ?? 0) >= threshold);
          }
        }
      }

      // Unified auto mode: if both keyword and fuzzy yield 0 hits for a conceptual
      // non-identifier query, seamlessly recover via semantic vector search.
      if (
        rawRows.length === 0 &&
        !decodedCursor &&
        input.mode === "auto" &&
        input.q &&
        !containsIdentifierOrEmail(input.q)
      ) {
        const queryVector = await this.embeddingProvider.embed(input.q);
        const rawSemanticCandidates = await this.repository.executeVectorSearch({
          queryVector,
          filters: input.filters,
          actorContext,
          candidateLimit: Math.min(config.pagination.hybridMaxCandidates, Math.max(input.limit * 4, 40)),
          sortBy: input.sortBy,
          sortOrder,
        });
        const semanticCandidates = rawSemanticCandidates.filter(
          (item) => (item.score ?? 0) >= 0.6,
        );
        if (semanticCandidates.length > 0) {
          resolvedMode = "semantic";
          usedFallback = true;
          fallbackReason = "Showing semantically related scholarships for your search.";
          strategyReason = fallbackReason;
          const semanticContextHash = computeSearchContextHash({
            q: input.q,
            resolvedMode: "semantic",
            filters: input.filters,
            sortBy: input.sortBy,
            sortOrder,
            actorType: actorContext.actorType,
            actorId: input.filters.scope === "saved" ? actorContext.actorId : null,
          });
          const paginatedSemantic = this.paginateHybridCandidates({
            candidates: semanticCandidates.map((item) => {
              const highlights = input.includeHighlights
                ? buildInProcessHighlights(item, input.q)
                : undefined;
              return highlights ? { ...item, highlights } : item;
            }),
            limit: input.limit,
            direction: input.direction,
            cursor: null,
            contextHash: semanticContextHash,
            secret: config.cursorSecret,
          });
          results = paginatedSemantic.pageItems;
          pagination = paginatedSemantic.pagination;
          const facetOutcome = await facetsPromise;
          const responsePayload: SearchResponsePayload = {
            success: true,
            query: input.q,
            requestedMode: input.mode,
            resolvedMode,
            results,
            pagination,
            ...(facetOutcome ? { facets: facetOutcome.facets } : {}),
            meta: {
              executionTimeMs: Math.round((performance.now() - startedAt) * 100) / 100,
              sortBy: input.sortBy,
              sortOrder,
              usedFallback,
              fallbackReason,
              strategyReason,
            },
          };
          return responsePayload;
        }
      }

      resolvedMode = activeMode;
      const paginated = this.paginateSearchSequenceRows({
        rows: rawRows,
        limit: input.limit,
        direction: input.direction,
        hasCursor: Boolean(decodedCursor),
        contextHash: activeContextHash,
        secret: config.cursorSecret,
      });

      results = paginated.pageItems;
      pagination = paginated.pagination;

      if (usedFallback && input.includeFacets && results.length > 0) {
        const fuzzyFacetOutcome = await this.repository.executeFacets({
          q: input.q,
          resolvedMode: "fuzzy",
          filters: input.filters,
          actorContext,
        });
        const total = Math.max(fuzzyFacetOutcome.totalCount ?? 0, results.length);
        pagination = {
          ...pagination,
          estimatedTotal: total,
          totalIsLowerBound: fuzzyFacetOutcome.totalIsLowerBound,
        };
        const executionTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;
        const fuzzyPayload: SearchResponsePayload = {
          success: true,
          query: input.q,
          requestedMode: input.mode,
          resolvedMode,
          results,
          pagination,
          facets: fuzzyFacetOutcome.facets,
          meta: {
            executionTimeMs,
            sortBy: input.sortBy,
            sortOrder,
            usedFallback,
            ...(fallbackReason ? { fallbackReason } : {}),
            strategyReason,
          },
        };
        if (cacheKey) {
          searchResponseCache.set(cacheKey, {
            expiresAt: Date.now() + SEARCH_RESULT_CACHE_TTL_MS,
            payload: fuzzyPayload,
          });
        }
        return fuzzyPayload;
      }
    }

    const facetOutcome = await facetsPromise;
    if (facetOutcome && pagination.estimatedTotal === null) {
      pagination = {
        ...pagination,
        estimatedTotal: facetOutcome.totalCount,
        totalIsLowerBound: facetOutcome.totalIsLowerBound,
      };
    }
    const executionTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;

    if (input.q && !input.cursor) {
      void this.repository
        .recordSearchTelemetry({
          query: input.q,
          mode: input.mode,
          resultCount: results.length,
          actorContext,
        })
        .catch(() => {});
    }

    const payload: SearchResponsePayload = {
      success: true,
      query: input.q,
      requestedMode: input.mode,
      resolvedMode,
      results,
      pagination,
      ...(facetOutcome ? { facets: facetOutcome.facets } : {}),
      meta: {
        executionTimeMs,
        sortBy: input.sortBy,
        sortOrder,
        usedFallback,
        ...(fallbackReason ? { fallbackReason } : {}),
        strategyReason,
      },
    };

    if (cacheKey) {
      if (searchResponseCache.size >= SEARCH_RESULT_CACHE_MAX_ENTRIES) {
        const firstKey = searchResponseCache.keys().next().value;
        if (firstKey) searchResponseCache.delete(firstKey);
      }
      searchResponseCache.set(cacheKey, {
        expiresAt: Date.now() + SEARCH_RESULT_CACHE_TTL_MS,
        payload,
      });
    }

    return payload;
    };

    if (!cacheKey) {
      return executeUncached();
    }
    const promise = executeUncached().finally(() => {
      inFlightSearches.delete(cacheKey);
    });
    inFlightSearches.set(cacheKey, promise);
    return promise;
  }

  private paginateSearchSequenceRows(options: {
    rows: Array<ScholarshipSearchItem & { paginationToken?: string }>;
    limit: number;
    direction: "next" | "previous";
    hasCursor: boolean;
    contextHash: string;
    secret: string;
  }): {
    pageItems: ScholarshipSearchItem[];
    pagination: CursorPaginationMeta;
  } {
    const hasMoreInDirection = options.rows.length > options.limit;
    const sliced = options.rows.slice(0, options.limit);
    const ordered =
      options.direction === "previous" ? [...sliced].reverse() : sliced;

    const firstToken = ordered[0]?.paginationToken;
    const lastToken = ordered[ordered.length - 1]?.paginationToken;

    const hasNextPage =
      options.direction === "next"
        ? hasMoreInDirection
        : options.hasCursor && ordered.length > 0;
    const hasPreviousPage =
      options.direction === "previous" ? hasMoreInDirection : options.hasCursor;

    const nextCursor =
      hasNextPage && lastToken
        ? encodeSearchCursor(
            {
              v: 1,
              kind: "search_sequence_token",
              contextHash: options.contextHash,
              sequenceToken: lastToken,
              direction: "next",
            } satisfies SearchSequenceCursorPayload,
            options.secret,
          )
        : null;

    const previousCursor =
      hasPreviousPage && firstToken
        ? encodeSearchCursor(
            {
              v: 1,
              kind: "search_sequence_token",
              contextHash: options.contextHash,
              sequenceToken: firstToken,
              direction: "previous",
            } satisfies SearchSequenceCursorPayload,
            options.secret,
          )
        : null;

    const pageItems = ordered.map((item) => {
      const clean = { ...item };
      delete clean.paginationToken;
      return clean;
    });

    return {
      pageItems,
      pagination: {
        strategy: "search_sequence_token",
        pageSize: options.limit,
        hasNextPage,
        hasPreviousPage,
        nextCursor,
        previousCursor,
        estimatedTotal: null,
      },
    };
  }

  private paginateHybridCandidates(options: {
    candidates: ScholarshipSearchItem[];
    limit: number;
    direction: "next" | "previous";
    cursor: HybridCandidateCursorPayload | null;
    contextHash: string;
    secret: string;
  }): {
    pageItems: ScholarshipSearchItem[];
    pagination: CursorPaginationMeta;
  } {
    const totalCandidates = options.candidates.length;
    let startOffset = 0;

    if (options.cursor) {
      const matchIndex = options.candidates.findIndex(
        (item) => item._id === options.cursor?.lastId,
      );
      const anchorOffset = matchIndex >= 0 ? matchIndex : options.cursor.offset;

      if (options.direction === "next") {
        startOffset = anchorOffset + 1;
      } else {
        startOffset = Math.max(0, anchorOffset - options.limit);
      }
    }

    const endOffset = Math.min(totalCandidates, startOffset + options.limit);
    const pageItems = options.candidates.slice(startOffset, endOffset);
    const hasNextPage = endOffset < totalCandidates;
    const hasPreviousPage = startOffset > 0;

    const lastItem = pageItems[pageItems.length - 1];
    const firstItem = pageItems[0];

    const nextCursor =
      hasNextPage && lastItem
        ? encodeSearchCursor(
            {
              v: 1,
              kind: "hybrid_candidate_keyset",
              contextHash: options.contextHash,
              offset: endOffset - 1,
              lastScore: lastItem.score ?? 0,
              lastId: lastItem._id,
              direction: "next",
            },
            options.secret,
          )
        : null;

    const previousCursor =
      hasPreviousPage && firstItem
        ? encodeSearchCursor(
            {
              v: 1,
              kind: "hybrid_candidate_keyset",
              contextHash: options.contextHash,
              offset: startOffset,
              lastScore: firstItem.score ?? 0,
              lastId: firstItem._id,
              direction: "previous",
            },
            options.secret,
          )
        : null;

    return {
      pageItems,
      pagination: {
        strategy: "hybrid_candidate_keyset",
        pageSize: options.limit,
        hasNextPage,
        hasPreviousPage,
        nextCursor,
        previousCursor,
        estimatedTotal: totalCandidates,
        candidatePoolSize: totalCandidates,
      },
    };
  }

  async suggest(
    options: { q: string; limit: number; filters: SearchFilters },
    rawActorContext: SearchActorContext,
  ): Promise<{
    suggestions: AutocompleteSuggestion[];
    popularMatches: string[];
    recentMatches: string[];
  }> {
    const actorContext = await this.enforceAuthorization(
      options.filters,
      rawActorContext,
    );

    const canCachePublic =
      !options.filters.scope || options.filters.scope === "public";
    const cacheKey = canCachePublic
      ? JSON.stringify({
          q: options.q.toLowerCase(),
          limit: options.limit,
          filters: options.filters,
        })
      : null;

    if (cacheKey && actorContext.actorType === "anonymous") {
      const cached = suggestionsCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.payload;
      }
    }

    const shouldFetchRecent =
      actorContext.actorType !== "anonymous" || Boolean(actorContext.sessionHash);

    const [suggestions, popular, recent] = await Promise.all([
      this.repository.executeAutocomplete({
        q: options.q,
        limit: options.limit,
        filters: options.filters,
        actorContext,
      }),
      this.repository.getPopularQueries(5).catch(() => []),
      shouldFetchRecent
        ? this.repository.getRecentQueries(actorContext, 5).catch(() => [])
        : Promise.resolve([]),
    ]);

    const lowerQ = options.q.toLowerCase();
    const popularMatches = popular
      .map((item) => item.query)
      .filter((q) => q.toLowerCase().includes(lowerQ))
      .slice(0, 3);
    const recentMatches = recent
      .map((item) => item.query)
      .filter((q) => q.toLowerCase().includes(lowerQ))
      .slice(0, 3);

    const result = {
      suggestions,
      popularMatches,
      recentMatches,
    };

    if (cacheKey && actorContext.actorType === "anonymous") {
      if (suggestionsCache.size >= SEARCH_RESULT_CACHE_MAX_ENTRIES) {
        const firstKey = suggestionsCache.keys().next().value;
        if (firstKey) suggestionsCache.delete(firstKey);
      }
      suggestionsCache.set(cacheKey, {
        expiresAt: Date.now() + SUGGESTIONS_CACHE_TTL_MS,
        payload: { ...result, recentMatches: [] },
      });
    }

    return result;
  }

  async getFacets(
    options: { q: string; filters: SearchFilters },
    rawActorContext: SearchActorContext,
  ): Promise<FacetSummary> {
    const actorContext = await this.enforceAuthorization(
      options.filters,
      rawActorContext,
    );
    const outcome = await this.repository.executeFacets({
      q: options.q,
      filters: options.filters,
      actorContext,
    });
    return outcome.facets;
  }

  async getPopular(limit: number) {
    return this.repository.getPopularQueries(limit);
  }

  async getRecent(actorContext: SearchActorContext, limit: number) {
    return this.repository.getRecentQueries(actorContext, limit);
  }

  async getHealth(): Promise<{
    indexes: IndexHealthReport;
    embeddings: Awaited<ReturnType<SearchRepository["getEmbeddingStatusSummary"]>>;
    provider: { name: string; model: string; dimensions: number };
  }> {
    const [indexes, embeddings] = await Promise.all([
      this.repository.getIndexHealthCached(true),
      this.repository.getEmbeddingStatusSummary(),
    ]);
    return {
      indexes,
      embeddings,
      provider: {
        name: this.embeddingProvider.name,
        model: this.embeddingProvider.model,
        dimensions: this.embeddingProvider.dimensions,
      },
    };
  }
}
