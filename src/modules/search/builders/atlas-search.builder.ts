import { Types } from "mongoose";
import { getSearchConfig } from "../config/search.config";
import type {
  PaginationDirection,
  ResolvedSearchMode,
  SearchActorContext,
  SearchFilters,
  SearchSortBy,
  SortOrder,
} from "../types/search.types";
import {
  containsIdentifierOrEmail,
  isObjectIdString,
  isQuotedPhraseQuery,
  isSensitiveOrIdentifierToken,
  stripSurroundingQuotes,
  tokenizeSearchQuery,
} from "../utils/normalization";

export const PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION = {
  _id: 1,
  title: 1,
  type: 1,
  Amount: 1,
  Deadline: 1,
  Eligibility: 1,
  About: 1,
  Benefits: 1,
  Region: 1,
  Documents: 1,
  ApplyLink: 1,
  Gender: 1,
  Category: 1,
  CourseCategory: 1,
  State: 1,
  Education: 1,
  Note: 1,
  createdAt: 1,
  updatedAt: 1,
} as const;

export function resolveDeadlineRange(
  filters: SearchFilters,
  now: Date,
): { gte?: Date; lte?: Date; lt?: Date } | null {
  let gte = filters.deadlineFrom ? new Date(filters.deadlineFrom) : undefined;
  let lte = filters.deadlineTo ? new Date(filters.deadlineTo) : undefined;
  let lt: Date | undefined;

  if (filters.status === "active") {
    if (!gte || gte.getTime() < now.getTime()) {
      gte = now;
    }
  } else if (filters.status === "closing_soon") {
    const plus30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (!gte || gte.getTime() < now.getTime()) {
      gte = now;
    }
    if (!lte || lte.getTime() > plus30Days.getTime()) {
      lte = plus30Days;
    }
  } else if (filters.status === "expired") {
    if (!lt || lt.getTime() > now.getTime()) {
      lt = now;
    }
  }

  if (!gte && !lte && !lt) {
    return null;
  }

  return {
    ...(gte ? { gte } : {}),
    ...(lte ? { lte } : {}),
    ...(lt ? { lt } : {}),
  };
}

/**
 * Builds Atlas Search filter clauses including server-side authorization checks.
 * Returns `null` when an authorized filter (e.g. saved scholarships) resolves to an empty set.
 */
export function buildAtlasFilterClauses(
  filters: SearchFilters,
  actorContext: SearchActorContext,
  now = new Date(),
): Array<Record<string, unknown>> | null {
  const clauses: Array<Record<string, unknown>> = [];

  if (filters.scope === "saved") {
    const ids = actorContext.savedScholarshipIds ?? [];
    if (ids.length === 0) {
      return null;
    }
    clauses.push({
      in: {
        path: "_id",
        value: ids.map((id) => new Types.ObjectId(id)),
      },
    });
  }

  if (filters.types?.length) {
    clauses.push({
      in: {
        path: "type",
        value: filters.types.map((v) => v.toLowerCase()),
      },
    });
  }

  if (filters.categories?.length) {
    clauses.push({
      in: {
        path: "Category",
        value: filters.categories.map((v) => v.toLowerCase()),
      },
    });
  }

  if (filters.courseCategories?.length) {
    clauses.push({
      in: {
        path: "CourseCategory",
        value: filters.courseCategories.map((v) => v.toLowerCase()),
      },
    });
  }

  if (filters.educationLevels?.length) {
    clauses.push({
      in: {
        path: "Education",
        value: filters.educationLevels.map((v) => v.toLowerCase()),
      },
    });
  }

  if (filters.genders?.length) {
    clauses.push({
      in: {
        path: "Gender",
        value: filters.genders.map((v) => v.toLowerCase()),
      },
    });
  }

  if (filters.states?.length) {
    clauses.push({
      in: {
        path: "State",
        value: filters.states.map((v) => v.toLowerCase()),
      },
    });
  }

  if (filters.regions?.length) {
    clauses.push({
      compound: {
        should: filters.regions.map((region) => ({
          text: {
            query: region,
            path: "Region",
          },
        })),
        minimumShouldMatch: 1,
      },
    });
  }

  if (filters.minAmount !== undefined || filters.maxAmount !== undefined) {
    clauses.push({
      range: {
        path: "Amount",
        ...(filters.minAmount !== undefined ? { gte: filters.minAmount } : {}),
        ...(filters.maxAmount !== undefined ? { lte: filters.maxAmount } : {}),
      },
    });
  }

  const deadlineRange = resolveDeadlineRange(filters, now);
  if (deadlineRange) {
    if (
      deadlineRange.gte &&
      deadlineRange.lt &&
      deadlineRange.gte.getTime() >= deadlineRange.lt.getTime()
    ) {
      return null;
    }
    if (
      deadlineRange.gte &&
      deadlineRange.lte &&
      deadlineRange.gte.getTime() > deadlineRange.lte.getTime()
    ) {
      return null;
    }
    clauses.push({
      range: {
        path: "Deadline",
        ...deadlineRange,
      },
    });
  }

  return clauses;
}

export function buildAtlasSearchOperator(
  q: string,
  resolvedMode: ResolvedSearchMode,
  filterClauses: Array<Record<string, unknown>>,
): Record<string, unknown> {
  const { weights, fuzzy } = getSearchConfig();
  const filterPart = filterClauses.length ? { filter: filterClauses } : {};

  if (!q) {
    return {
      compound: {
        must: [{ exists: { path: "_id" } }],
        ...filterPart,
      },
    };
  }

  if (isObjectIdString(q)) {
    return {
      compound: {
        must: [
          {
            equals: {
              path: "_id",
              value: new Types.ObjectId(q),
              score: { boost: { value: weights.exactIdBoost } },
            },
          },
        ],
        ...filterPart,
      },
    };
  }

  if (isQuotedPhraseQuery(q)) {
    const phraseText = stripSurroundingQuotes(q);
    return {
      compound: {
        should: [
          {
            phrase: {
              query: phraseText,
              path: "title",
              slop: 0,
              score: { boost: { value: weights.exactTitleBoost } },
            },
          },
          {
            phrase: {
              query: phraseText,
              path: ["Eligibility", "About", "Benefits", "Documents", "Note"],
              slop: 0,
              score: { boost: { value: weights.aboutBoost } },
            },
          },
        ],
        minimumShouldMatch: 1,
        ...filterPart,
      },
    };
  }

  if (containsIdentifierOrEmail(q)) {
    return {
      compound: {
        should: [
          {
            equals: {
              path: "ApplyLink",
              value: q.toLowerCase(),
              score: { boost: { value: weights.exactIdBoost } },
            },
          },
          {
            text: {
              query: q,
              path: "title",
              score: { boost: { value: weights.titleKeywordBoost } },
            },
          },
          {
            text: {
              query: q,
              path: ["Eligibility", "About", "Benefits", "Documents", "Note"],
              score: { boost: { value: weights.aboutBoost } },
            },
          },
        ],
        minimumShouldMatch: 1,
        ...filterPart,
      },
    };
  }

  const shouldClauses: Array<Record<string, unknown>> = [
    {
      equals: {
        path: "title",
        value: q.toLowerCase(),
        score: { boost: { value: weights.exactTitleBoost } },
      },
    },
    {
      phrase: {
        query: q,
        path: "title",
        slop: 1,
        score: { boost: { value: weights.titlePhraseBoost } },
      },
    },
    {
      autocomplete: {
        query: q,
        path: "title",
        score: { boost: { value: weights.titlePrefixBoost } },
      },
    },
    {
      text: {
        query: q,
        path: "title",
        score: { boost: { value: weights.titleKeywordBoost } },
      },
    },
    {
      text: {
        query: q,
        path: { value: "title", multi: "english" },
        score: { boost: { value: weights.titleKeywordBoost * 0.8 } },
      },
    },
    {
      text: {
        query: q,
        path: "Eligibility",
        score: { boost: { value: weights.eligibilityBoost } },
      },
    },
    {
      text: {
        query: q,
        path: "About",
        score: { boost: { value: weights.aboutBoost } },
      },
    },
    {
      text: {
        query: q,
        path: "Benefits",
        score: { boost: { value: weights.benefitsBoost } },
      },
    },
    {
      text: {
        query: q,
        path: ["Region", "CourseCategory", "Category", "State", "Education", "type"],
        score: { boost: { value: weights.taxonomyBoost } },
      },
    },
    {
      text: {
        query: q,
        path: ["Documents", "Note"],
        score: { boost: { value: weights.documentsAndNoteBoost } },
      },
    },
  ];

  if (resolvedMode === "fuzzy") {
    const tokens = tokenizeSearchQuery(q).filter(
      (token) =>
        token.length >= fuzzy.minTermLength &&
        !isSensitiveOrIdentifierToken(token),
    );

    for (const token of tokens.slice(0, 6)) {
      const maxEdits =
        token.length >= fuzzy.longTermThreshold
          ? fuzzy.longTermMaxEdits
          : fuzzy.shortTermMaxEdits;

      shouldClauses.push(
        {
          text: {
            query: token,
            path: "title",
            fuzzy: {
              maxEdits,
              prefixLength: fuzzy.prefixLength,
              maxExpansions: fuzzy.maxExpansions,
            },
            score: { boost: { value: weights.fuzzyTitleBoost } },
          },
        },
        {
          text: {
            query: token,
            path: ["Eligibility", "About"],
            fuzzy: {
              maxEdits: 1,
              prefixLength: fuzzy.prefixLength,
              maxExpansions: fuzzy.maxExpansions,
            },
            score: { boost: { value: weights.fuzzyDescriptionBoost } },
          },
        },
      );
    }
  }

  return {
    compound: {
      should: shouldClauses,
      minimumShouldMatch: 1,
      ...filterPart,
    },
  };
}

export function buildAtlasSortSpec(
  sortBy: SearchSortBy,
  sortOrder: SortOrder,
): Record<string, unknown> {
  const dir = sortOrder === "asc" ? 1 : -1;

  switch (sortBy) {
    case "newest":
      return { createdAt: -1, _id: -1 };
    case "oldest":
      return { createdAt: 1, _id: 1 };
    case "alphabetical":
      return { title: dir, _id: dir };
    case "deadline":
      return { Deadline: dir, _id: dir };
    case "amount":
      return { Amount: dir, _id: dir };
    case "relevance":
    default:
      return { score: { $meta: "searchScore" }, _id: 1 };
  }
}

export function buildAtlasSearchPipeline(options: {
  q: string;
  resolvedMode: ResolvedSearchMode;
  filterClauses: Array<Record<string, unknown>>;
  sortBy: SearchSortBy;
  sortOrder: SortOrder;
  limit: number;
  sequenceToken?: string;
  direction: PaginationDirection;
  includeHighlights: boolean;
}): Array<Record<string, unknown>> {
  const { indexes } = getSearchConfig();
  const operator = buildAtlasSearchOperator(
    options.q,
    options.resolvedMode,
    options.filterClauses,
  );
  const sort = buildAtlasSortSpec(options.sortBy, options.sortOrder);

  const searchStage: Record<string, unknown> = {
    index: indexes.searchIndexName,
    ...operator,
    sort,
  };

  if (options.includeHighlights && options.q) {
    searchStage.highlight = {
      path: ["title", "About", "Eligibility", "Benefits", "Note"],
      maxCharsToExamine: 50_000,
      maxNumPassages: 3,
    };
  }

  if (options.sequenceToken) {
    if (options.direction === "previous") {
      searchStage.searchBefore = options.sequenceToken;
    } else {
      searchStage.searchAfter = options.sequenceToken;
    }
  }

  const projectStage: Record<string, unknown> = {
    ...PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION,
    score: { $meta: "searchScore" },
    paginationToken: { $meta: "searchSequenceToken" },
    ...(options.includeHighlights && options.q
      ? { highlights: { $meta: "searchHighlights" } }
      : {}),
  };

  return [
    { $search: searchStage },
    { $limit: options.limit + 1 },
    { $project: projectStage },
  ];
}

export function buildAutocompletePipeline(options: {
  q: string;
  limit: number;
  filterClauses: Array<Record<string, unknown>>;
}): Array<Record<string, unknown>> {
  const { indexes } = getSearchConfig();
  const filterPart = options.filterClauses.length
    ? { filter: options.filterClauses }
    : {};

  return [
    {
      $search: {
        index: indexes.searchIndexName,
        compound: {
          should: [
            {
              autocomplete: {
                query: options.q,
                path: "title",
                score: { boost: { value: 8 } },
              },
            },
            {
              autocomplete: {
                query: options.q,
                path: "title",
                fuzzy: {
                  maxEdits: 1,
                  prefixLength: 2,
                  maxExpansions: 20,
                },
                score: { boost: { value: 2 } },
              },
            },
            {
              autocomplete: {
                query: options.q,
                path: "Region",
                score: { boost: { value: 1.5 } },
              },
            },
          ],
          minimumShouldMatch: 1,
          ...filterPart,
        },
        highlight: {
          path: "title",
          maxCharsToExamine: 10_000,
          maxNumPassages: 1,
        },
      },
    },
    { $limit: options.limit },
    {
      $project: {
        _id: 1,
        title: 1,
        type: 1,
        Category: 1,
        State: 1,
        Amount: 1,
        Deadline: 1,
        highlights: { $meta: "searchHighlights" },
      },
    },
  ];
}

export function buildFacetMetaPipeline(options: {
  q: string;
  resolvedMode?: ResolvedSearchMode;
  filterClauses: Array<Record<string, unknown>>;
  now?: Date;
}): Array<Record<string, unknown>> {
  const { indexes } = getSearchConfig();
  const now = options.now ?? new Date();
  const startOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const plus30Days = new Date(startOfToday.getTime() + 30 * 24 * 60 * 60 * 1000);
  const plus180Days = new Date(startOfToday.getTime() + 180 * 24 * 60 * 60 * 1000);

  const operator = buildAtlasSearchOperator(
    options.q,
    options.resolvedMode === "fuzzy" ? "fuzzy" : "keyword",
    options.filterClauses,
  );

  return [
    {
      $searchMeta: {
        index: indexes.searchIndexName,
        count: { type: "lowerBound", threshold: 10_000 },
        facet: {
          operator,
          facets: {
            type: { type: "string", path: "type", numBuckets: 10 },
            category: { type: "string", path: "Category", numBuckets: 30 },
            courseCategory: {
              type: "string",
              path: "CourseCategory",
              numBuckets: 20,
            },
            education: { type: "string", path: "Education", numBuckets: 25 },
            gender: { type: "string", path: "Gender", numBuckets: 10 },
            state: { type: "string", path: "State", numBuckets: 40 },
            region: { type: "string", path: "Region", numBuckets: 30 },
            amountRange: {
              type: "number",
              path: "Amount",
              boundaries: [0, 25000, 100000, 500000],
              default: "500000+",
            },
            deadlineStatus: {
              type: "date",
              path: "Deadline",
              boundaries: [new Date(0), startOfToday, plus30Days, plus180Days],
              default: "later",
            },
          },
        },
      },
    },
  ];
}
