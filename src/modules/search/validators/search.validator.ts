import { z } from "zod";
import { getSearchConfig } from "../config/search.config";
import { SearchValidationError } from "../utils/errors";
import { canonicalizeFilters, normalizeQueryText } from "../utils/normalization";
import type {
  SearchFilters,
  SearchQueryInput,
  SearchSortBy,
  SortOrder,
} from "../types/search.types";

const searchModeSchema = z.enum(["auto", "keyword", "fuzzy", "semantic", "hybrid"]);
const sortBySchema = z.enum([
  "relevance",
  "newest",
  "oldest",
  "alphabetical",
  "deadline",
  "amount",
]);
const sortOrderSchema = z.enum(["asc", "desc"]);
const directionSchema = z.enum(["next", "previous"]);
const statusSchema = z.enum(["all", "active", "closing_soon", "expired"]);
const scopeSchema = z.enum(["public", "saved", "admin"]);

function parseMultiValueInput(raw: unknown, fieldName: string): string[] | undefined {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }

  const values: string[] = [];
  const rawList = Array.isArray(raw) ? raw : [raw];
  for (const item of rawList) {
    if (typeof item !== "string") {
      throw new SearchValidationError(`${fieldName} must be a string or list of strings.`);
    }
    for (const part of item.split(",")) {
      const trimmed = part.trim();
      if (trimmed.length > 80) {
        throw new SearchValidationError(`${fieldName} values must be 80 characters or fewer.`);
      }
      if (trimmed) {
        values.push(trimmed);
      }
    }
  }

  if (values.length > 20) {
    throw new SearchValidationError(`Too many values provided for ${fieldName}.`);
  }
  return values.length ? values : undefined;
}

function parseOptionalNumber(raw: unknown, fieldName: string): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num < 0 || num > 1_000_000_000) {
    throw new SearchValidationError(`${fieldName} must be a valid non-negative number.`);
  }
  return num;
}

function parseOptionalDate(raw: unknown, fieldName: string): Date | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  if (typeof raw !== "string") {
    throw new SearchValidationError(`${fieldName} must be a valid ISO date string.`);
  }
  const date = new Date(raw.trim());
  if (Number.isNaN(date.getTime())) {
    throw new SearchValidationError(`${fieldName} must be a valid ISO date.`);
  }
  return date;
}

function parseOptionalBoolean(raw: unknown, fallback: boolean): boolean {
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  throw new SearchValidationError("Boolean query parameter must be true or false.");
}

function defaultSortOrderFor(sortBy: SearchSortBy): SortOrder {
  switch (sortBy) {
    case "oldest":
    case "alphabetical":
    case "deadline":
      return "asc";
    case "relevance":
    case "newest":
    case "amount":
    default:
      return "desc";
  }
}

function formatZodIssues(issues: z.ZodIssue[]): string {
  return issues
    .map((issue) => `${issue.path.join(".") || "request"}: ${issue.message}`)
    .join("; ");
}

function parseFiltersFromRecord(record: Record<string, unknown>): SearchFilters {
  const minAmount = parseOptionalNumber(record.minAmount, "minAmount");
  const maxAmount = parseOptionalNumber(record.maxAmount, "maxAmount");
  if (
    minAmount !== undefined &&
    maxAmount !== undefined &&
    minAmount > maxAmount
  ) {
    throw new SearchValidationError("minAmount cannot be greater than maxAmount.");
  }

  const deadlineFrom = parseOptionalDate(record.deadlineFrom, "deadlineFrom");
  const deadlineTo = parseOptionalDate(record.deadlineTo, "deadlineTo");
  if (
    deadlineFrom !== undefined &&
    deadlineTo !== undefined &&
    deadlineFrom.getTime() > deadlineTo.getTime()
  ) {
    throw new SearchValidationError("deadlineFrom cannot be later than deadlineTo.");
  }

  const statusParsed =
    record.status !== undefined && record.status !== ""
      ? statusSchema.safeParse(String(record.status).trim())
      : null;
  if (statusParsed && !statusParsed.success) {
    throw new SearchValidationError(formatZodIssues(statusParsed.error.issues));
  }

  const scopeParsed =
    record.scope !== undefined && record.scope !== ""
      ? scopeSchema.safeParse(String(record.scope).trim())
      : null;
  if (scopeParsed && !scopeParsed.success) {
    throw new SearchValidationError(formatZodIssues(scopeParsed.error.issues));
  }

  return canonicalizeFilters({
    types: parseMultiValueInput(record.types ?? record.type, "type"),
    categories: parseMultiValueInput(record.categories ?? record.category, "category"),
    courseCategories: parseMultiValueInput(
      record.courseCategories ?? record.courseCategory,
      "courseCategory",
    ),
    educationLevels: parseMultiValueInput(
      record.educationLevels ?? record.education ?? record.classLevel,
      "education",
    ),
    genders: parseMultiValueInput(record.genders ?? record.gender, "gender"),
    states: parseMultiValueInput(record.states ?? record.state, "state"),
    regions: parseMultiValueInput(record.regions ?? record.region, "region"),
    minAmount,
    maxAmount,
    deadlineFrom,
    deadlineTo,
    status: statusParsed?.success ? statusParsed.data : undefined,
    scope: scopeParsed?.success ? scopeParsed.data : undefined,
  });
}

const rawGetSearchSchema = z
  .object({
    q: z.string().max(200).optional(),
    keyword: z.string().max(200).optional(),
    mode: searchModeSchema.optional().default("auto"),
    sortBy: sortBySchema.optional(),
    sortOrder: sortOrderSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
    cursor: z.string().max(1024).optional(),
    direction: directionSchema.optional().default("next"),
  })
  .passthrough();

export function validateSearchQuery(query: Record<string, unknown>): SearchQueryInput {
  const config = getSearchConfig();
  const rawCandidate = {
    q: typeof query.q === "string" ? query.q : undefined,
    keyword: typeof query.keyword === "string" ? query.keyword : undefined,
    mode: query.mode,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
    limit: query.limit,
    cursor: query.cursor,
    direction: query.direction,
  };

  if (query.q !== undefined && typeof query.q !== "string") {
    throw new SearchValidationError("q must be a single string value.");
  }
  if (query.keyword !== undefined && typeof query.keyword !== "string") {
    throw new SearchValidationError("keyword must be a single string value.");
  }

  const parsed = rawGetSearchSchema.safeParse(rawCandidate);
  if (!parsed.success) {
    throw new SearchValidationError(formatZodIssues(parsed.error.issues));
  }

  const rawQueryText = parsed.data.q ?? parsed.data.keyword ?? "";
  const q = normalizeQueryText(rawQueryText);
  if (q.length > config.query.maxLength) {
    throw new SearchValidationError(
      `Search query cannot exceed ${config.query.maxLength} characters.`,
    );
  }

  const sortBy: SearchSortBy =
    parsed.data.sortBy ?? (q ? "relevance" : "newest");
  const sortOrder: SortOrder =
    parsed.data.sortOrder ?? defaultSortOrderFor(sortBy);

  if (!parsed.data.cursor && parsed.data.direction === "previous") {
    throw new SearchValidationError(
      "A pagination cursor is required when navigating to a previous page.",
    );
  }

  const filters = parseFiltersFromRecord(query);

  return {
    q,
    mode: parsed.data.mode,
    filters,
    sortBy,
    sortOrder,
    limit: Math.min(parsed.data.limit, config.pagination.maxLimit),
    cursor: parsed.data.cursor?.trim() || undefined,
    direction: parsed.data.direction,
    includeFacets: parseOptionalBoolean(query.facets, false),
    includeHighlights: parseOptionalBoolean(query.highlights, true),
  };
}

export interface SuggestionsQueryInput {
  q: string;
  limit: number;
  filters: SearchFilters;
}

export function validateSuggestionsQuery(
  query: Record<string, unknown>,
): SuggestionsQueryInput {
  const config = getSearchConfig();
  const schema = z.object({
    q: z.string().max(config.autocomplete.maxQueryLength),
    limit: z.coerce
      .number()
      .int()
      .min(config.autocomplete.minLimit)
      .max(config.autocomplete.maxLimit)
      .optional()
      .default(config.autocomplete.defaultLimit),
  });

  if (typeof query.q !== "string") {
    throw new SearchValidationError("q parameter is required for autocomplete.");
  }

  const parsed = schema.safeParse({
    q: query.q,
    limit: query.limit,
  });
  if (!parsed.success) {
    throw new SearchValidationError(formatZodIssues(parsed.error.issues));
  }

  const q = normalizeQueryText(parsed.data.q);
  if (q.length < config.autocomplete.minChars) {
    throw new SearchValidationError(
      `Autocomplete requires at least ${config.autocomplete.minChars} characters.`,
    );
  }

  return {
    q,
    limit: parsed.data.limit,
    filters: parseFiltersFromRecord(query),
  };
}

export function validateFacetsQuery(query: Record<string, unknown>): {
  q: string;
  filters: SearchFilters;
} {
  const config = getSearchConfig();
  const rawQ = query.q ?? query.keyword ?? "";
  if (typeof rawQ !== "string") {
    throw new SearchValidationError("q must be a string.");
  }
  const q = normalizeQueryText(rawQ);
  if (q.length > config.query.maxLength) {
    throw new SearchValidationError(
      `Query cannot exceed ${config.query.maxLength} characters.`,
    );
  }
  return {
    q,
    filters: parseFiltersFromRecord(query),
  };
}

const filtersBodySchema = z
  .object({
    types: z.array(z.string().max(80)).max(20).optional(),
    categories: z.array(z.string().max(80)).max(20).optional(),
    courseCategories: z.array(z.string().max(80)).max(20).optional(),
    educationLevels: z.array(z.string().max(80)).max(20).optional(),
    genders: z.array(z.string().max(80)).max(20).optional(),
    states: z.array(z.string().max(80)).max(20).optional(),
    regions: z.array(z.string().max(80)).max(20).optional(),
    minAmount: z.number().min(0).max(1_000_000_000).optional(),
    maxAmount: z.number().min(0).max(1_000_000_000).optional(),
    deadlineFrom: z.string().optional(),
    deadlineTo: z.string().optional(),
    status: statusSchema.optional(),
    scope: scopeSchema.optional(),
  })
  .strict();

const semanticOrHybridBodySchema = z
  .object({
    query: z.string().min(1).max(200),
    filters: filtersBodySchema.optional(),
    sortBy: sortBySchema.optional(),
    sortOrder: sortOrderSchema.optional(),
    limit: z.number().int().min(1).max(100).optional().default(20),
    cursor: z.string().max(1024).optional(),
    direction: directionSchema.optional().default("next"),
    includeFacets: z.boolean().optional().default(false),
    includeHighlights: z.boolean().optional().default(true),
    weights: z
      .object({
        keyword: z.number().min(0.05).max(1),
        semantic: z.number().min(0.05).max(1),
      })
      .strict()
      .optional(),
  })
  .strict();

export function validatePostSearchBody(
  body: unknown,
  forcedMode: "semantic" | "hybrid",
): SearchQueryInput & { weights?: { keyword: number; semantic: number } } {
  const parsed = semanticOrHybridBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new SearchValidationError(formatZodIssues(parsed.error.issues));
  }

  const q = normalizeQueryText(parsed.data.query);
  if (!q) {
    throw new SearchValidationError("query must contain searchable characters.");
  }

  if (!parsed.data.cursor && parsed.data.direction === "previous") {
    throw new SearchValidationError(
      "A pagination cursor is required when navigating to a previous page.",
    );
  }

  const f = parsed.data.filters ?? {};
  const filtersRecord: Record<string, unknown> = {
    types: f.types,
    categories: f.categories,
    courseCategories: f.courseCategories,
    educationLevels: f.educationLevels,
    genders: f.genders,
    states: f.states,
    regions: f.regions,
    minAmount: f.minAmount,
    maxAmount: f.maxAmount,
    deadlineFrom: f.deadlineFrom,
    deadlineTo: f.deadlineTo,
    status: f.status,
    scope: f.scope,
  };

  const sortBy = parsed.data.sortBy ?? "relevance";
  const sortOrder = parsed.data.sortOrder ?? defaultSortOrderFor(sortBy);

  return {
    q,
    mode: forcedMode,
    filters: parseFiltersFromRecord(filtersRecord),
    sortBy,
    sortOrder,
    limit: parsed.data.limit,
    cursor: parsed.data.cursor?.trim() || undefined,
    direction: parsed.data.direction,
    includeFacets: parsed.data.includeFacets,
    includeHighlights: parsed.data.includeHighlights,
    weights: parsed.data.weights,
  };
}

export function validateHistoryLimitQuery(query: Record<string, unknown>): number {
  const parsed = z.coerce.number().int().min(1).max(20).optional().default(8).safeParse(query.limit);
  if (!parsed.success) {
    throw new SearchValidationError("limit must be an integer between 1 and 20.");
  }
  return parsed.data;
}

export function validateReindexBody(body: unknown): {
  scholarshipIds?: string[];
  force: boolean;
} {
  const schema = z
    .object({
      scholarshipIds: z
        .array(z.string().regex(/^[a-f\d]{24}$/i, "Invalid scholarship ObjectId."))
        .max(200)
        .optional(),
      force: z.boolean().optional().default(false),
    })
    .strict();

  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    throw new SearchValidationError(formatZodIssues(parsed.error.issues));
  }
  return parsed.data;
}
