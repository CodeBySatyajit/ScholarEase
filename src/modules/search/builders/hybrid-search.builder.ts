import { getSearchConfig } from "../config/search.config";
import type { SearchSortBy, SortOrder } from "../types/search.types";
import {
  buildAtlasSearchOperator,
  PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION,
} from "./atlas-search.builder";
import {
  buildCandidateSortStage,
  buildVectorSearchStage,
} from "./vector-search.builder";

export interface HybridWeights {
  keyword: number;
  semantic: number;
}

/**
 * Builds a MongoDB 8.0+ $rankFusion hybrid pipeline combining Atlas Search
 * full-text/fuzzy scoring with Atlas Vector Search semantic similarity.
 */
export function buildNativeRankFusionPipeline(options: {
  q: string;
  queryVector: number[];
  filterClauses: Array<Record<string, unknown>>;
  vectorFilter?: Record<string, unknown>;
  regions?: string[];
  candidateLimit: number;
  sortBy: SearchSortBy;
  sortOrder: SortOrder;
  weights?: HybridWeights;
}): Array<Record<string, unknown>> {
  const { indexes, weights: defaultWeights } = getSearchConfig();
  const keywordWeight =
    options.weights?.keyword ?? defaultWeights.hybridKeywordWeight;
  const semanticWeight =
    options.weights?.semantic ?? defaultWeights.hybridSemanticWeight;

  const keywordOperator = buildAtlasSearchOperator(
    options.q,
    "fuzzy",
    options.filterClauses,
  );

  const pipeline: Array<Record<string, unknown>> = [
    {
      $rankFusion: {
        input: {
          pipelines: {
            keyword: [
              {
                $search: {
                  index: indexes.searchIndexName,
                  ...keywordOperator,
                },
              },
              { $limit: options.candidateLimit },
            ],
            semantic: [
              buildVectorSearchStage({
                queryVector: options.queryVector,
                limit: options.candidateLimit,
                filter: options.vectorFilter,
              }),
            ],
          },
        },
        combination: {
          weights: {
            keyword: keywordWeight,
            semantic: semanticWeight,
          },
        },
        scoreDetails: true,
      },
    },
    {
      $addFields: {
        score: { $meta: "score" },
      },
    },
  ];

  if (options.regions?.length) {
    const normalizedRegions = options.regions.map((r) => r.trim().toLowerCase());
    pipeline.push({
      $match: {
        $expr: {
          $in: [
            { $toLower: { $trim: { input: { $ifNull: ["$Region", ""] } } } },
            normalizedRegions,
          ],
        },
      },
    });
  }

  pipeline.push(
    { $sort: buildCandidateSortStage(options.sortBy, options.sortOrder) },
    { $limit: options.candidateLimit },
    {
      $project: {
        ...PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION,
        score: 1,
      },
    },
  );

  return pipeline;
}

/**
 * Deterministic application-level Reciprocal Rank Fusion fallback for environments
 * running older MongoDB versions where $rankFusion is unavailable.
 */
export function fuseCandidatesRRF<T extends { _id: unknown }>(options: {
  keywordResults: T[];
  semanticResults: T[];
  keywordWeight: number;
  semanticWeight: number;
  k?: number;
}): Array<T & { score: number }> {
  const k = options.k ?? 60;
  const merged = new Map<string, { doc: T; score: number }>();

  options.keywordResults.forEach((doc, idx) => {
    const id = String(doc._id);
    const contrib = options.keywordWeight * (1 / (k + idx + 1));
    merged.set(id, { doc, score: contrib });
  });

  options.semanticResults.forEach((doc, idx) => {
    const id = String(doc._id);
    const contrib = options.semanticWeight * (1 / (k + idx + 1));
    const existing = merged.get(id);
    if (existing) {
      existing.score += contrib;
    } else {
      merged.set(id, { doc, score: contrib });
    }
  });

  return [...merged.values()]
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      return String(left.doc._id).localeCompare(String(right.doc._id));
    })
    .map((entry) => ({
      ...entry.doc,
      score: entry.score,
    }));
}
