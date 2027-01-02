import { createHash, createHmac, timingSafeEqual } from "crypto";
import { SearchValidationError } from "./errors";
import type {
  PaginationDirection,
  ResolvedSearchMode,
  SearchFilters,
  SearchSortBy,
  SortOrder,
} from "../types/search.types";

export interface SearchSequenceCursorPayload {
  v: 1;
  kind: "search_sequence_token";
  contextHash: string;
  sequenceToken: string;
  direction: PaginationDirection;
}

export interface HybridCandidateCursorPayload {
  v: 1;
  kind: "hybrid_candidate_keyset";
  contextHash: string;
  offset: number;
  lastScore: number;
  lastId: string;
  direction: PaginationDirection;
}

export interface DatabaseKeysetCursorPayload {
  v: 1;
  kind: "database_keyset";
  contextHash: string;
  lastValue: string | number | null;
  lastId: string;
  direction: PaginationDirection;
}

export type DecodedSearchCursor =
  | SearchSequenceCursorPayload
  | HybridCandidateCursorPayload
  | DatabaseKeysetCursorPayload;

export interface SearchCursorContextInput {
  q: string;
  resolvedMode: ResolvedSearchMode;
  filters: SearchFilters;
  sortBy: SearchSortBy;
  sortOrder: SortOrder;
  actorType: string;
  actorId: string | null;
}

function stableNormalize(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(stableNormalize);
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined) {
        sorted[key] = stableNormalize(record[key]);
      }
    }
    return sorted;
  }
  return value;
}

export function computeSearchContextHash(
  context: SearchCursorContextInput,
): string {
  const canonical = JSON.stringify(stableNormalize(context));
  return createHash("sha256").update(canonical).digest("hex").slice(0, 24);
}

function signPayload(encodedBody: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedBody).digest("base64url");
}

export function encodeSearchCursor(
  payload: DecodedSearchCursor,
  secret: string,
): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(body, secret);
  return `${body}.${signature}`;
}

export function decodeAndVerifySearchCursor(
  token: string,
  expectedContextHash: string,
  secret: string,
): DecodedSearchCursor {
  if (!token || typeof token !== "string" || token.length > 1024) {
    throw new SearchValidationError("Pagination cursor format is invalid.");
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new SearchValidationError("Pagination cursor is malformed.");
  }

  const [body, providedSig] = parts;
  if (!body || !providedSig) {
    throw new SearchValidationError("Pagination cursor is malformed.");
  }

  const expectedSig = signPayload(body, secret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new SearchValidationError("Pagination cursor signature is invalid.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    throw new SearchValidationError("Pagination cursor payload could not be read.");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new SearchValidationError("Pagination cursor payload is invalid.");
  }

  const candidate = parsed as Partial<DecodedSearchCursor>;
  if (candidate.v !== 1 || typeof candidate.contextHash !== "string") {
    throw new SearchValidationError("Pagination cursor version is unsupported.");
  }

  if (candidate.contextHash !== expectedContextHash) {
    throw new SearchValidationError(
      "Pagination cursor does not match the current search query, filters, or sort order.",
    );
  }

  if (
    candidate.kind === "search_sequence_token" &&
    typeof candidate.sequenceToken === "string" &&
    candidate.sequenceToken.length > 0 &&
    (candidate.direction === "next" || candidate.direction === "previous")
  ) {
    return candidate as SearchSequenceCursorPayload;
  }

  if (
    candidate.kind === "hybrid_candidate_keyset" &&
    typeof candidate.offset === "number" &&
    Number.isInteger(candidate.offset) &&
    candidate.offset >= 0 &&
    typeof candidate.lastScore === "number" &&
    Number.isFinite(candidate.lastScore) &&
    typeof candidate.lastId === "string" &&
    /^[a-f\d]{24}$/i.test(candidate.lastId) &&
    (candidate.direction === "next" || candidate.direction === "previous")
  ) {
    return candidate as HybridCandidateCursorPayload;
  }

  if (
    candidate.kind === "database_keyset" &&
    typeof candidate.lastId === "string" &&
    /^[a-f\d]{24}$/i.test(candidate.lastId) &&
    (candidate.direction === "next" || candidate.direction === "previous")
  ) {
    return candidate as DatabaseKeysetCursorPayload;
  }

  throw new SearchValidationError("Pagination cursor fields are invalid.");
}
