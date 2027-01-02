import mongoose, { Types } from "mongoose";
import { getAtlasSearchIndexHealth } from "../../../infrastructure/mongodb/search-indexes/deploy";
import { getSearchConfig } from "../config/search.config";
import { EmbeddingJob } from "../models/EmbeddingJob";
import { SearchPopularStat } from "../models/SearchPopularStat";
import { SearchQueryLog } from "../models/SearchQueryLog";
import type {
  AutocompleteSuggestion,
  FacetBucket,
  FacetSummary,
  HighlightSegment,
  IndexHealthReport,
  PaginationDirection,
  ResolvedSearchMode,
  ScholarshipSearchItem,
  SearchActorContext,
  SearchFilters,
  SearchHighlight,
  SearchSortBy,
  SortOrder,
} from "../types/search.types";
import {
  buildAtlasFilterClauses,
  buildAtlasSearchPipeline,
  buildAutocompletePipeline,
  buildFacetMetaPipeline,
  PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION,
} from "../builders/atlas-search.builder";
import { buildVectorPreFilter, buildVectorSearchPipeline } from "../builders/vector-search.builder";
import {
  buildNativeRankFusionPipeline,
  fuseCandidatesRRF,
  type HybridWeights,
} from "../builders/hybrid-search.builder";
import { SearchTimeoutError, SearchUnavailableError } from "../utils/errors";
import { normalizeQueryText } from "../utils/normalization";

interface RawSearchDoc extends Record<string, unknown> {
  _id: Types.ObjectId;
  title: string;
  type: string;
  Amount: number;
  Deadline: Date | string;
  Eligibility: string;
  About?: string;
  Benefits?: string;
  Region?: string;
  Documents?: string;
  ApplyLink?: string;
  Gender?: string;
  Category?: string;
  CourseCategory?: string;
  State?: string;
  Education?: string;
  Note?: string;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  score?: number;
  paginationToken?: string;
  highlights?: Array<{
    path?: string;
    score?: number;
    texts?: Array<{ value?: string; type?: string }>;
  }>;
}

interface RawFacetBucket {
  _id: unknown;
  count: number;
}

interface RawSearchMetaResult {
  facet?: Record<string, { buckets?: RawFacetBucket[] }>;
  count?: { total?: number; lowerBound?: number };
}

function mapHighlights(
  raw?: RawSearchDoc["highlights"],
): SearchHighlight[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw
    .filter((item) => typeof item.path === "string" && Array.isArray(item.texts))
    .map((item) => ({
      path: String(item.path),
      ...(typeof item.score === "number" ? { score: item.score } : {}),
      texts: (item.texts ?? []).map((seg) => ({
        value: String(seg.value ?? ""),
        type: seg.type === "hit" ? "hit" : "text",
      })),
    }));
}

function serializeIsoDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return "";
}

export function mapRawScholarshipDoc(
  doc: RawSearchDoc,
  matchSource: ResolvedSearchMode,
): ScholarshipSearchItem & { paginationToken?: string } {
  const mapped: ScholarshipSearchItem & { paginationToken?: string } = {
    _id: doc._id.toString(),
    title: doc.title,
    type: doc.type,
    Amount: doc.Amount,
    Deadline: serializeIsoDate(doc.Deadline),
    Eligibility: doc.Eligibility,
    ...(doc.About !== undefined ? { About: doc.About } : {}),
    ...(doc.Benefits !== undefined ? { Benefits: doc.Benefits } : {}),
    ...(doc.Region !== undefined ? { Region: doc.Region } : {}),
    ...(doc.Documents !== undefined ? { Documents: doc.Documents } : {}),
    ...(doc.ApplyLink !== undefined ? { ApplyLink: doc.ApplyLink } : {}),
    ...(doc.Gender !== undefined ? { Gender: doc.Gender } : {}),
    ...(doc.Category !== undefined ? { Category: doc.Category } : {}),
    ...(doc.CourseCategory !== undefined
      ? { CourseCategory: doc.CourseCategory }
      : {}),
    ...(doc.State !== undefined ? { State: doc.State } : {}),
    ...(doc.Education !== undefined ? { Education: doc.Education } : {}),
    ...(doc.Note !== undefined ? { Note: doc.Note } : {}),
    ...(doc.createdAt !== undefined
      ? { createdAt: serializeIsoDate(doc.createdAt) }
      : {}),
    ...(doc.updatedAt !== undefined
      ? { updatedAt: serializeIsoDate(doc.updatedAt) }
      : {}),
    ...(typeof doc.score === "number" ? { score: doc.score } : {}),
    matchSource,
    ...(typeof doc.paginationToken === "string"
      ? { paginationToken: doc.paginationToken }
      : {}),
  };

  const highlights = mapHighlights(doc.highlights);
  if (highlights) {
    mapped.highlights = highlights;
  }
  return mapped;
}

function formatAmountBucketLabel(id: unknown): string {
  if (id === 0) return "0 - 25,000";
  if (id === 25000) return "25,000 - 1,00,000";
  if (id === 100000) return "1,00,000 - 5,00,000";
  if (id === "500000+") return "5,00,000+";
  return String(id);
}

function formatDeadlineBucketLabel(id: unknown, now: Date): string {
  if (id === "later") return "upcoming_long_term";
  const parsed = id instanceof Date ? id : new Date(String(id));
  if (Number.isNaN(parsed.getTime())) return String(id);
  const ts = parsed.getTime();
  if (ts < 10_000_000) return "expired";
  const startOfToday = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  if (Math.abs(ts - startOfToday) < 86_400_000) return "closing_soon";
  return "active_upcoming";
}

function normalizeFacetBuckets(
  buckets: RawFacetBucket[] | undefined,
  transform?: (id: unknown) => string,
): FacetBucket[] {
  if (!Array.isArray(buckets)) return [];
  const merged = new Map<string, number>();
  for (const b of buckets) {
    if (b._id === null || b._id === undefined || b.count <= 0) continue;
    const rawLabel = transform ? transform(b._id) : String(b._id).trim();
    if (!rawLabel) continue;
    merged.set(rawLabel, (merged.get(rawLabel) ?? 0) + b.count);
  }
  return [...merged.entries()].map(([value, count]) => ({ value, count }));
}

function isAtlasTimeoutError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const err = error as { code?: number; codeName?: string; message?: string };
  return (
    err.code === 50 ||
    err.codeName === "MaxTimeMSExpired" ||
    Boolean(err.message?.includes("MaxTimeMSExpired"))
  );
}

function isRankFusionUnsupportedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const err = error as { code?: number; codeName?: string; message?: string };
  return (
    err.code === 40324 ||
    Boolean(err.message?.includes("Unrecognized pipeline stage name: '$rankFusion'"))
  );
}

function isAtlasIndexMissingError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const err = error as { code?: number; codeName?: string; message?: string };
  return (
    err.code === 6047401 ||
    err.code === 31082 ||
    Boolean(err.message?.includes("SearchNotEnabled")) ||
    Boolean(err.message?.includes("index not found")) ||
    Boolean(err.message?.includes("$search"))
  );
}

export class SearchRepository {
  private healthCache: { expiresAt: number; report: IndexHealthReport } | null = null;
  private popularCache: {
    expiresAt: number;
    items: Array<{ query: string; count: number; lastSearchedAt: string }>;
  } | null = null;
  private facetCache = new Map<
    string,
    {
      expiresAt: number;
      facets: FacetSummary;
      totalCount: number | null;
      totalIsLowerBound: boolean;
    }
  >();

  private get scholarshipCollection() {
    const { indexes } = getSearchConfig();
    return mongoose.connection.collection(indexes.collectionName);
  }

  private async runAggregation<T>(pipeline: Array<Record<string, unknown>>): Promise<T[]> {
    const { query } = getSearchConfig();
    try {
      return (await this.scholarshipCollection
        .aggregate(pipeline, { maxTimeMS: query.defaultTimeoutMs })
        .toArray()) as T[];
    } catch (error) {
      if (isAtlasTimeoutError(error)) {
        throw new SearchTimeoutError();
      }
      if (isAtlasIndexMissingError(error)) {
        throw new SearchUnavailableError(
          "Atlas Search indexes are not ready yet. Please try again shortly.",
        );
      }
      throw error;
    }
  }

  async getAuthorizedSavedIds(userId: string): Promise<string[]> {
    if (!Types.ObjectId.isValid(userId)) return [];
    const userInfo = await mongoose.connection
      .collection("userinfos")
      .findOne(
        { userID: new Types.ObjectId(userId) },
        { projection: { savedScholarships: 1 } },
      );
    const saved = (userInfo as { savedScholarships?: Types.ObjectId[] } | null)
      ?.savedScholarships;
    if (!Array.isArray(saved)) return [];
    return saved.map((id) => id.toString());
  }

  async executeAtlasTextSearch(options: {
    q: string;
    resolvedMode: ResolvedSearchMode;
    filters: SearchFilters;
    actorContext: SearchActorContext;
    sortBy: SearchSortBy;
    sortOrder: SortOrder;
    limit: number;
    sequenceToken?: string;
    direction: PaginationDirection;
    includeHighlights: boolean;
  }): Promise<Array<ScholarshipSearchItem & { paginationToken?: string }>> {
    const filterClauses = buildAtlasFilterClauses(
      options.filters,
      options.actorContext,
    );
    if (filterClauses === null) {
      return [];
    }

    const pipeline = buildAtlasSearchPipeline({
      q: options.q,
      resolvedMode: options.resolvedMode,
      filterClauses,
      sortBy: options.sortBy,
      sortOrder: options.sortOrder,
      limit: options.limit,
      sequenceToken: options.sequenceToken,
      direction: options.direction,
      includeHighlights: options.includeHighlights,
    });

    const rows = await this.runAggregation<RawSearchDoc>(pipeline);
    return rows.map((row) => mapRawScholarshipDoc(row, options.resolvedMode));
  }

  async executeVectorSearch(options: {
    queryVector: number[];
    filters: SearchFilters;
    actorContext: SearchActorContext;
    candidateLimit: number;
    sortBy: SearchSortBy;
    sortOrder: SortOrder;
  }): Promise<ScholarshipSearchItem[]> {
    const preFilter = buildVectorPreFilter(options.filters, options.actorContext);
    if (preFilter.impossible) {
      return [];
    }

    const pipeline = buildVectorSearchPipeline({
      queryVector: options.queryVector,
      candidateLimit: options.candidateLimit,
      filter: preFilter.filter,
      regions: options.filters.regions,
      sortBy: options.sortBy,
      sortOrder: options.sortOrder,
    });

    const rows = await this.runAggregation<RawSearchDoc>(pipeline);
    return rows.map((row) => mapRawScholarshipDoc(row, "semantic"));
  }

  async executeHybridSearch(options: {
    q: string;
    queryVector: number[];
    filters: SearchFilters;
    actorContext: SearchActorContext;
    candidateLimit: number;
    sortBy: SearchSortBy;
    sortOrder: SortOrder;
    weights?: HybridWeights;
  }): Promise<ScholarshipSearchItem[]> {
    const filterClauses = buildAtlasFilterClauses(
      options.filters,
      options.actorContext,
    );
    const preFilter = buildVectorPreFilter(options.filters, options.actorContext);
    if (filterClauses === null || preFilter.impossible) {
      return [];
    }

    const nativePipeline = buildNativeRankFusionPipeline({
      q: options.q,
      queryVector: options.queryVector,
      filterClauses,
      vectorFilter: preFilter.filter,
      regions: options.filters.regions,
      candidateLimit: options.candidateLimit,
      sortBy: options.sortBy,
      sortOrder: options.sortOrder,
      weights: options.weights,
    });

    try {
      const rows = await this.runAggregation<RawSearchDoc>(nativePipeline);
      return rows.map((row) => mapRawScholarshipDoc(row, "hybrid"));
    } catch (error) {
      if (!isRankFusionUnsupportedError(error)) {
        throw error;
      }

      const { weights: defaultWeights } = getSearchConfig();
      const [keywordRows, semanticRows] = await Promise.all([
        this.executeAtlasTextSearch({
          q: options.q,
          resolvedMode: "fuzzy",
          filters: options.filters,
          actorContext: options.actorContext,
          sortBy: "relevance",
          sortOrder: "desc",
          limit: options.candidateLimit - 1,
          direction: "next",
          includeHighlights: false,
        }),
        this.executeVectorSearch({
          queryVector: options.queryVector,
          filters: options.filters,
          actorContext: options.actorContext,
          candidateLimit: options.candidateLimit,
          sortBy: "relevance",
          sortOrder: "desc",
        }),
      ]);

      return fuseCandidatesRRF({
        keywordResults: keywordRows,
        semanticResults: semanticRows,
        keywordWeight: options.weights?.keyword ?? defaultWeights.hybridKeywordWeight,
        semanticWeight: options.weights?.semantic ?? defaultWeights.hybridSemanticWeight,
      }).map((item) => ({ ...item, matchSource: "hybrid" as const }));
    }
  }

  async executeAutocomplete(options: {
    q: string;
    limit: number;
    filters: SearchFilters;
    actorContext: SearchActorContext;
  }): Promise<AutocompleteSuggestion[]> {
    const filterClauses = buildAtlasFilterClauses(
      options.filters,
      options.actorContext,
    );
    if (filterClauses === null) return [];

    const pipeline = buildAutocompletePipeline({
      q: options.q,
      limit: options.limit,
      filterClauses,
    });

    const rows = await this.runAggregation<RawSearchDoc>(pipeline);
    return rows.map((row) => {
      const mappedHighlights = mapHighlights(row.highlights);
      const titleHighlight = mappedHighlights?.find((h) => h.path === "title");
      const segments: HighlightSegment[] = titleHighlight?.texts ?? [
        { value: row.title, type: "text" },
      ];
      return {
        id: row._id.toString(),
        title: row.title,
        type: row.type,
        ...(row.Category ? { category: row.Category } : {}),
        ...(row.State ? { state: row.State } : {}),
        amount: row.Amount,
        deadline: serializeIsoDate(row.Deadline),
        source: "scholarship" as const,
        highlights: segments,
      };
    });
  }

  async executeFacets(options: {
    q: string;
    resolvedMode?: ResolvedSearchMode;
    filters: SearchFilters;
    actorContext: SearchActorContext;
  }): Promise<{
    facets: FacetSummary;
    totalCount: number | null;
    totalIsLowerBound: boolean;
  }> {
    const cacheKey = JSON.stringify({
      q: options.q,
      resolvedMode: options.resolvedMode ?? "keyword",
      filters: options.filters,
      actorId: options.filters.scope === "saved" ? options.actorContext.actorId : null,
    });
    const cached = this.facetCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        facets: cached.facets,
        totalCount: cached.totalCount,
        totalIsLowerBound: cached.totalIsLowerBound,
      };
    }

    const filterClauses = buildAtlasFilterClauses(
      options.filters,
      options.actorContext,
    );
    if (filterClauses === null) {
      return {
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
        totalCount: 0,
        totalIsLowerBound: false,
      };
    }

    const now = new Date();
    const pipeline = buildFacetMetaPipeline({
      q: options.q,
      resolvedMode: options.resolvedMode,
      filterClauses,
      now,
    });
    const [meta] = await this.runAggregation<RawSearchMetaResult>(pipeline);
    const rawFacets = meta?.facet ?? {};

    const facets: FacetSummary = {
      type: normalizeFacetBuckets(rawFacets.type?.buckets),
      category: normalizeFacetBuckets(rawFacets.category?.buckets),
      courseCategory: normalizeFacetBuckets(rawFacets.courseCategory?.buckets),
      education: normalizeFacetBuckets(rawFacets.education?.buckets),
      gender: normalizeFacetBuckets(rawFacets.gender?.buckets),
      state: normalizeFacetBuckets(rawFacets.state?.buckets),
      region: normalizeFacetBuckets(rawFacets.region?.buckets),
      amountRange: normalizeFacetBuckets(
        rawFacets.amountRange?.buckets,
        formatAmountBucketLabel,
      ),
      deadlineStatus: normalizeFacetBuckets(
        rawFacets.deadlineStatus?.buckets,
        (id) => formatDeadlineBucketLabel(id, now),
      ),
    };

    const rawCount = meta?.count?.total ?? meta?.count?.lowerBound ?? null;
    const totalIsLowerBound =
      typeof meta?.count?.lowerBound === "number" &&
      meta.count.lowerBound >= 10_000;

    const { cache } = getSearchConfig();
    this.facetCache.set(cacheKey, {
      facets,
      totalCount: rawCount,
      totalIsLowerBound,
      expiresAt: Date.now() + cache.facetTtlMs,
    });

    return {
      facets,
      totalCount: rawCount,
      totalIsLowerBound,
    };
  }

  async fetchHighlightMapForIds(
    q: string,
    ids: string[],
  ): Promise<Map<string, SearchHighlight[]>> {
    if (!q || ids.length === 0) return new Map();
    const objectIds = ids
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (objectIds.length === 0) return new Map();

    const { indexes } = getSearchConfig();
    const pipeline: Array<Record<string, unknown>> = [
      {
        $search: {
          index: indexes.searchIndexName,
          compound: {
            filter: [{ in: { path: "_id", value: objectIds } }],
            should: [
              {
                text: {
                  query: q,
                  path: ["title", "About", "Eligibility", "Benefits", "Note"],
                },
              },
              {
                exists: { path: "_id" },
              },
            ],
            minimumShouldMatch: 1,
          },
          highlight: {
            path: ["title", "About", "Eligibility", "Benefits", "Note"],
            maxCharsToExamine: 30_000,
            maxNumPassages: 2,
          },
        },
      },
      { $limit: objectIds.length },
      { $project: { _id: 1, highlights: { $meta: "searchHighlights" } } },
    ];

    const rows = await this.runAggregation<RawSearchDoc>(pipeline);
    const result = new Map<string, SearchHighlight[]>();
    for (const row of rows) {
      const mapped = mapHighlights(row.highlights);
      if (mapped?.length) {
        result.set(row._id.toString(), mapped);
      }
    }
    return result;
  }

  async getIndexHealthCached(forceRefresh = false): Promise<IndexHealthReport> {
    const { cache } = getSearchConfig();
    if (!forceRefresh && this.healthCache && this.healthCache.expiresAt > Date.now()) {
      return this.healthCache.report;
    }
    const report = await getAtlasSearchIndexHealth();
    this.healthCache = {
      report,
      expiresAt: Date.now() + cache.healthTtlMs,
    };
    return report;
  }

  async recordSearchTelemetry(options: {
    query: string;
    mode: "auto" | "keyword" | "fuzzy" | "semantic" | "hybrid";
    resultCount: number;
    actorContext: SearchActorContext;
  }): Promise<void> {
    const displayQuery = normalizeQueryText(options.query);
    if (!displayQuery || displayQuery.length < 2) return;
    const normalizedQuery = displayQuery.toLowerCase();

    await Promise.all([
      SearchQueryLog.create({
        normalizedQuery,
        displayQuery,
        mode: options.mode,
        resultCount: options.resultCount,
        actorType: options.actorContext.actorType,
        actorId: options.actorContext.actorId,
        sessionHash: options.actorContext.sessionHash,
        createdAt: new Date(),
      }),
      options.resultCount > 0
        ? SearchPopularStat.findOneAndUpdate(
            { normalizedQuery },
            {
              $set: {
                displayQuery,
                lastResultCount: options.resultCount,
                lastSearchedAt: new Date(),
              },
              $inc: { count: 1 },
            },
            { upsert: true },
          )
        : Promise.resolve(),
    ]);
    this.popularCache = null;
  }

  async getPopularQueries(
    limit: number,
  ): Promise<Array<{ query: string; count: number; lastSearchedAt: string }>> {
    const { cache } = getSearchConfig();
    if (this.popularCache && this.popularCache.expiresAt > Date.now()) {
      return this.popularCache.items.slice(0, limit);
    }

    const docs = await SearchPopularStat.find({ lastResultCount: { $gt: 0 } })
      .sort({ count: -1, lastSearchedAt: -1 })
      .limit(20)
      .select({ displayQuery: 1, count: 1, lastSearchedAt: 1, _id: 0 })
      .lean();

    const items = docs.map((doc) => ({
      query: doc.displayQuery,
      count: doc.count,
      lastSearchedAt: doc.lastSearchedAt.toISOString(),
    }));
    this.popularCache = {
      items,
      expiresAt: Date.now() + cache.popularTtlMs,
    };
    return items.slice(0, limit);
  }

  async getRecentQueries(
    actorContext: SearchActorContext,
    limit: number,
  ): Promise<Array<{ query: string; mode: string; searchedAt: string }>> {
    let filter: Record<string, unknown> | null = null;
    if (actorContext.actorType !== "anonymous" && actorContext.actorId) {
      filter = {
        actorType: actorContext.actorType,
        actorId: actorContext.actorId,
      };
    } else if (actorContext.sessionHash) {
      filter = {
        actorType: "anonymous",
        sessionHash: actorContext.sessionHash,
      };
    }
    if (!filter) return [];

    const rows = await SearchQueryLog.aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$normalizedQuery",
          query: { $first: "$displayQuery" },
          mode: { $first: "$mode" },
          searchedAt: { $first: "$createdAt" },
        },
      },
      { $sort: { searchedAt: -1 } },
      { $limit: limit },
    ]);

    return rows.map((row) => ({
      query: String(row.query),
      mode: String(row.mode),
      searchedAt:
        row.searchedAt instanceof Date
          ? row.searchedAt.toISOString()
          : String(row.searchedAt),
    }));
  }

  async getEmbeddingStatusSummary(): Promise<{
    totalScholarships: number;
    readyEmbeddings: number;
    pendingEmbeddings: number;
    failedEmbeddings: number;
    queuedJobs: Record<string, number>;
  }> {
    const { embedding } = getSearchConfig();
    const [totalScholarships, readyEmbeddings, pendingEmbeddings, failedEmbeddings, jobGroups] =
      await Promise.all([
        this.scholarshipCollection.countDocuments({}),
        this.scholarshipCollection.countDocuments({
          "searchEmbeddingMeta.status": "ready",
          "searchEmbeddingMeta.version": embedding.version,
          "searchEmbeddingMeta.dimensions": embedding.dimensions,
        }),
        EmbeddingJob.countDocuments({ status: { $in: ["pending", "processing"] } }),
        EmbeddingJob.countDocuments({ status: { $in: ["failed", "dead"] } }),
        EmbeddingJob.aggregate([
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
      ]);

    const queuedJobs: Record<string, number> = {};
    for (const group of jobGroups) {
      queuedJobs[String(group._id)] = Number(group.count);
    }

    return {
      totalScholarships,
      readyEmbeddings,
      pendingEmbeddings,
      failedEmbeddings,
      queuedJobs,
    };
  }

  async fetchScholarshipsByIds(ids: string[]): Promise<ScholarshipSearchItem[]> {
    const objectIds = ids
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!objectIds.length) return [];

    const docs = (await this.scholarshipCollection
      .find({ _id: { $in: objectIds } }, { projection: PUBLIC_SCHOLARSHIP_SEARCH_PROJECTION })
      .toArray()) as RawSearchDoc[];
    return docs.map((doc) => mapRawScholarshipDoc(doc, "keyword"));
  }
}
