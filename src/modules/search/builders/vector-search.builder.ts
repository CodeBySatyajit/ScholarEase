import { Types } from "mongoose";
import { getSearchConfig } from "../config/search.config";
import type {
  SearchActorContext,
  SearchFilters,
  SearchSortBy,
  SortOrder,
} from "../types/search.types";
import {
  PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION,
  resolveDeadlineRange,
} from "./atlas-search.builder";

/**
 * Builds an Atlas Vector Search MQL pre-filter object for mapped filter fields.
 * Returns `null` when authorization resolves to zero accessible IDs.
 */
export function buildVectorPreFilter(
  filters: SearchFilters,
  actorContext: SearchActorContext,
  now = new Date(),
): { filter: Record<string, unknown> | undefined; impossible: boolean } {
  const conditions: Array<Record<string, unknown>> = [];

  if (filters.scope === "saved") {
    const ids = actorContext.savedScholarshipIds ?? [];
    if (ids.length === 0) {
      return { filter: undefined, impossible: true };
    }
    conditions.push({
      _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
    });
  }

  if (filters.types?.length) {
    conditions.push({ type: { $in: filters.types } });
  }
  if (filters.categories?.length) {
    conditions.push({ Category: { $in: filters.categories } });
  }
  if (filters.courseCategories?.length) {
    conditions.push({ CourseCategory: { $in: filters.courseCategories } });
  }
  if (filters.educationLevels?.length) {
    conditions.push({ Education: { $in: filters.educationLevels } });
  }
  if (filters.genders?.length) {
    conditions.push({ Gender: { $in: filters.genders } });
  }
  if (filters.states?.length) {
    conditions.push({ State: { $in: filters.states } });
  }

  if (filters.minAmount !== undefined || filters.maxAmount !== undefined) {
    conditions.push({
      Amount: {
        ...(filters.minAmount !== undefined ? { $gte: filters.minAmount } : {}),
        ...(filters.maxAmount !== undefined ? { $lte: filters.maxAmount } : {}),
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
      return { filter: undefined, impossible: true };
    }
    if (
      deadlineRange.gte &&
      deadlineRange.lte &&
      deadlineRange.gte.getTime() > deadlineRange.lte.getTime()
    ) {
      return { filter: undefined, impossible: true };
    }

    conditions.push({
      Deadline: {
        ...(deadlineRange.gte ? { $gte: deadlineRange.gte } : {}),
        ...(deadlineRange.lte ? { $lte: deadlineRange.lte } : {}),
        ...(deadlineRange.lt ? { $lt: deadlineRange.lt } : {}),
      },
    });
  }

  if (conditions.length === 0) {
    return { filter: undefined, impossible: false };
  }
  if (conditions.length === 1) {
    return { filter: conditions[0], impossible: false };
  }
  return { filter: { $and: conditions }, impossible: false };
}

export function buildCandidateSortStage(
  sortBy: SearchSortBy,
  sortOrder: SortOrder,
): Record<string, 1 | -1> {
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
      return { score: dir, _id: 1 };
  }
}

export function buildVectorSearchStage(options: {
  queryVector: number[];
  limit: number;
  filter?: Record<string, unknown>;
}): Record<string, unknown> {
  const { indexes, pagination } = getSearchConfig();
  const numCandidates = Math.min(
    pagination.vectorMaxCandidates,
    Math.max(
      pagination.vectorMinCandidates,
      options.limit * pagination.vectorNumCandidatesMultiplier,
    ),
  );

  return {
    $vectorSearch: {
      index: indexes.vectorIndexName,
      path: "searchEmbedding",
      queryVector: options.queryVector,
      numCandidates,
      limit: options.limit,
      ...(options.filter ? { filter: options.filter } : {}),
    },
  };
}

export function buildVectorSearchPipeline(options: {
  queryVector: number[];
  candidateLimit: number;
  filter?: Record<string, unknown>;
  regions?: string[];
  sortBy: SearchSortBy;
  sortOrder: SortOrder;
}): Array<Record<string, unknown>> {
  const pipeline: Array<Record<string, unknown>> = [
    buildVectorSearchStage({
      queryVector: options.queryVector,
      limit: options.candidateLimit,
      filter: options.filter,
    }),
    {
      $addFields: {
        score: { $meta: "vectorSearchScore" },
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
    {
      $project: {
        ...PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION,
        score: 1,
      },
    },
  );

  return pipeline;
}
