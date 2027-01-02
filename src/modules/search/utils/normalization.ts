import { createHash } from "crypto";
import type { SearchFilters } from "../types/search.types";

const KNOWN_CATEGORIES = [
  "General",
  "Open",
  "EWS",
  "OBC",
  "OBC-NCL",
  "OBC-CL",
  "SEBC",
  "SC",
  "ST",
  "VJNT",
  "NT-A",
  "NT-B",
  "NT-C",
  "NT-D",
  "SBC",
  "Minority",
  "Other",
  "All",
];

const STATE_ALIASES: Record<string, string[]> = {
  "madhya pradesh": ["madhya pradesh", "madhaya pradesh"],
  "madhaya pradesh": ["madhya pradesh", "madhaya pradesh"],
};

export function normalizeQueryText(input: string): string {
  return input.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export function tokenizeSearchQuery(normalized: string): string[] {
  return normalized.match(/[\p{L}\p{N}-]+/gu) ?? [];
}

export function isObjectIdString(value: string): boolean {
  return /^[a-f\d]{24}$/i.test(value.trim());
}

export function isQuotedPhraseQuery(normalized: string): boolean {
  return /^".+"$/.test(normalized) && normalized.length >= 3;
}

export function stripSurroundingQuotes(normalized: string): string {
  if (isQuotedPhraseQuery(normalized)) {
    return normalized.slice(1, -1).trim();
  }
  return normalized;
}

/**
 * Prevents fuzzy matching on sensitive identifiers, emails, URLs, and reference numbers.
 */
export function isSensitiveOrIdentifierToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return true;
  if (isObjectIdString(trimmed)) return true;
  if (trimmed.includes("@") || trimmed.includes("://")) return true;
  if (/^[a-z0-9._%+-]+\.[a-z]{2,}$/i.test(trimmed)) return true;
  if (/^\d+$/.test(trimmed)) return true;
  if (/^[a-f\d]{6,}$/i.test(trimmed)) return true;
  if (/[A-Z0-9]{2,}-\d{2,}/.test(trimmed)) return true;
  return false;
}

export function containsIdentifierOrEmail(normalized: string): boolean {
  if (isObjectIdString(normalized)) return true;
  if (normalized.includes("@") || normalized.includes("://")) return true;
  return tokenizeSearchQuery(normalized).some(isSensitiveOrIdentifierToken);
}

export function expandStateValues(values: string[]): string[] {
  const expanded = new Set<string>();
  for (const raw of values) {
    const lower = raw.trim().toLowerCase();
    if (!lower) continue;
    const aliases = STATE_ALIASES[lower];
    if (aliases) {
      for (const alias of aliases) expanded.add(alias);
    } else {
      expanded.add(lower);
    }
  }
  return [...expanded];
}

export function normalizeCategoryValues(values: string[]): string[] {
  const normalized = new Set<string>();
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const canonical = KNOWN_CATEGORIES.find(
      (candidate) => candidate.toLowerCase() === trimmed.toLowerCase(),
    );
    normalized.add(canonical ?? trimmed);
  }
  return [...normalized];
}

export function normalizeLowercaseValues(values: string[]): string[] {
  const normalized = new Set<string>();
  for (const raw of values) {
    const lower = raw.trim().toLowerCase();
    if (lower) normalized.add(lower);
  }
  return [...normalized];
}

export function canonicalizeFilters(filters: SearchFilters): SearchFilters {
  const next: SearchFilters = {};
  if (filters.types?.length) {
    next.types = normalizeLowercaseValues(filters.types);
  }
  if (filters.categories?.length) {
    next.categories = normalizeCategoryValues(filters.categories);
  }
  if (filters.courseCategories?.length) {
    next.courseCategories = normalizeLowercaseValues(filters.courseCategories);
  }
  if (filters.educationLevels?.length) {
    next.educationLevels = normalizeLowercaseValues(filters.educationLevels);
  }
  if (filters.genders?.length) {
    next.genders = normalizeLowercaseValues(filters.genders);
  }
  if (filters.states?.length) {
    next.states = expandStateValues(filters.states);
  }
  if (filters.regions?.length) {
    next.regions = normalizeLowercaseValues(filters.regions);
  }
  if (typeof filters.minAmount === "number") {
    next.minAmount = filters.minAmount;
  }
  if (typeof filters.maxAmount === "number") {
    next.maxAmount = filters.maxAmount;
  }
  if (filters.deadlineFrom) {
    next.deadlineFrom = filters.deadlineFrom;
  }
  if (filters.deadlineTo) {
    next.deadlineTo = filters.deadlineTo;
  }
  if (filters.status && filters.status !== "all") {
    next.status = filters.status;
  }
  if (filters.scope && filters.scope !== "public") {
    next.scope = filters.scope;
  }
  return next;
}

export interface SearchableScholarshipRecord {
  _id?: unknown;
  title?: string;
  type?: string;
  Amount?: number;
  About?: string;
  Eligibility?: string;
  Benefits?: string;
  Region?: string;
  Documents?: string;
  Gender?: string;
  Category?: string;
  CourseCategory?: string;
  State?: string;
  Education?: string;
  Note?: string;
}

/**
 * Builds deterministic normalized text from searchable scholarship fields for embedding generation.
 * Excludes non-semantic transport URLs and transient operational metadata.
 */
export function buildNormalizedSearchText(
  doc: SearchableScholarshipRecord,
  maxChars = 4000,
): string {
  const clean = (val?: string | number | null): string =>
    val === undefined || val === null
      ? ""
      : String(val).normalize("NFKC").replace(/\s+/g, " ").trim();

  const segments: string[] = [];
  const push = (label: string, value?: string | number | null) => {
    const cleaned = clean(value);
    if (cleaned) {
      segments.push(`${label}: ${cleaned}`);
    }
  };

  push("Title", doc.title);
  push("Provider Type", doc.type);
  push("Category", doc.Category);
  push("Education Level", doc.Education);
  push("Course Stream", doc.CourseCategory);
  push("Gender Eligibility", doc.Gender);
  push("State", doc.State);
  push("Region", doc.Region);
  if (typeof doc.Amount === "number" && Number.isFinite(doc.Amount)) {
    push("Award Amount INR", doc.Amount);
  }
  push("About", doc.About);
  push("Eligibility", doc.Eligibility);
  push("Benefits", doc.Benefits);
  push("Required Documents", doc.Documents);
  push("Additional Notes", doc.Note);

  const combined = segments.join("\n");
  return combined.length > maxChars ? combined.slice(0, maxChars) : combined;
}

export function computeContentHash(
  normalizedText: string,
  embeddingVersion: number,
): string {
  return createHash("sha256")
    .update(`v${embeddingVersion}:${normalizedText}`)
    .digest("hex");
}

export function hashSessionIdentifier(sessionId: string, secret: string): string {
  return createHash("sha256")
    .update(`${secret}:session:${sessionId}`)
    .digest("hex")
    .slice(0, 32);
}
