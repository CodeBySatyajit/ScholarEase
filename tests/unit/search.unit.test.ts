import { describe, expect, it } from "vitest";
import { fuseCandidatesRRF } from "../../src/modules/search/builders/hybrid-search.builder";
import {
  LocalSemanticEmbeddingProvider,
  l2Normalize,
} from "../../src/modules/search/services/embedding.service";
import { decideSearchStrategy } from "../../src/modules/search/services/search-router.service";
import {
  computeSearchContextHash,
  decodeAndVerifySearchCursor,
  encodeSearchCursor,
} from "../../src/modules/search/utils/cursor";
import { SearchValidationError } from "../../src/modules/search/utils/errors";
import {
  buildNormalizedSearchText,
  computeContentHash,
  containsIdentifierOrEmail,
  expandStateValues,
  isSensitiveOrIdentifierToken,
  normalizeCategoryValues,
  normalizeQueryText,
} from "../../src/modules/search/utils/normalization";
import {
  validatePostSearchBody,
  validateReindexBody,
  validateSearchQuery,
  validateSuggestionsQuery,
} from "../../src/modules/search/validators/search.validator";

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
  }
  return dot;
}

describe("Search normalization and identifier guards", () => {
  it("normalizes unicode whitespace and trims text", () => {
    expect(normalizeQueryText("  Reliance   Scholarship\t2025  ")).toBe(
      "Reliance Scholarship 2025",
    );
  });

  it("identifies sensitive identifiers, emails, URLs, and ref codes to exclude from fuzzy search", () => {
    expect(isSensitiveOrIdentifierToken("student@example.com")).toBe(true);
    expect(isSensitiveOrIdentifierToken("https://scholarships.gov.in")).toBe(true);
    expect(isSensitiveOrIdentifierToken("694a09510ea597870d1172f1")).toBe(true);
    expect(isSensitiveOrIdentifierToken("REF-202501")).toBe(true);
    expect(isSensitiveOrIdentifierToken("123456")).toBe(true);
    expect(isSensitiveOrIdentifierToken("engineering")).toBe(false);
    expect(containsIdentifierOrEmail("apply at help@nsp.gov.in")).toBe(true);
  });

  it("expands Madhya Pradesh state alias and canonicalizes category casing", () => {
    expect(expandStateValues(["Madhya Pradesh"])).toEqual([
      "madhya pradesh",
      "madhaya pradesh",
    ]);
    expect(normalizeCategoryValues(["obc-ncl", "general", "sc"])).toEqual([
      "OBC-NCL",
      "General",
      "SC",
    ]);
  });

  it("builds deterministic normalized text and content hash sensitive to relevant field edits", () => {
    const base = {
      title: "STEM Merit Scholarship",
      type: "private",
      Amount: 50000,
      About: "Supports B.Tech students",
      Eligibility: "Merit based",
      Benefits: "Tuition fee waiver",
      Documents: "Marksheet",
    };
    const text1 = buildNormalizedSearchText(base);
    const text2 = buildNormalizedSearchText({ ...base });
    expect(text1).toBe(text2);
    expect(computeContentHash(text1, 1)).toBe(computeContentHash(text2, 1));
    expect(computeContentHash(text1, 1)).not.toBe(
      computeContentHash(text1, 2),
    );
  });
});

describe("Zod search validators", () => {
  it("parses valid GET search query with defaults and multi-select filters", () => {
    const parsed = validateSearchQuery({
      q: "engineering",
      type: "government,private",
      state: ["Maharashtra", "Karnataka"],
      minAmount: "10000",
      maxAmount: "200000",
      facets: "true",
    });

    expect(parsed.q).toBe("engineering");
    expect(parsed.mode).toBe("auto");
    expect(parsed.limit).toBe(20);
    expect(parsed.sortBy).toBe("relevance");
    expect(parsed.filters.types).toEqual(["government", "private"]);
    expect(parsed.filters.states).toEqual(["maharashtra", "karnataka"]);
    expect(parsed.filters.minAmount).toBe(10000);
    expect(parsed.filters.maxAmount).toBe(200000);
    expect(parsed.includeFacets).toBe(true);
  });

  it("rejects oversized limits, invalid ranges, and previous navigation without cursor", () => {
    expect(() => validateSearchQuery({ limit: "250" })).toThrow(
      SearchValidationError,
    );
    expect(() =>
      validateSearchQuery({ minAmount: "50000", maxAmount: "10000" }),
    ).toThrow(SearchValidationError);
    expect(() =>
      validateSearchQuery({ direction: "previous" }),
    ).toThrow(SearchValidationError);
  });

  it("enforces autocomplete minimum 2 chars and 5-8 suggestion limit", () => {
    expect(() => validateSuggestionsQuery({ q: "a" })).toThrow(
      SearchValidationError,
    );
    expect(() => validateSuggestionsQuery({ q: "ab", limit: "20" })).toThrow(
      SearchValidationError,
    );
    const valid = validateSuggestionsQuery({ q: "rel", limit: "6" });
    expect(valid.q).toBe("rel");
    expect(valid.limit).toBe(6);
  });

  it("rejects unknown fields or arbitrary Mongo operators in POST search bodies", () => {
    expect(() =>
      validatePostSearchBody(
        {
          query: "engineering",
          $where: "this.Amount > 0",
        },
        "hybrid",
      ),
    ).toThrow(SearchValidationError);

    const ok = validatePostSearchBody(
      {
        query: "financial aid for engineering",
        limit: 10,
        weights: { keyword: 0.6, semantic: 0.4 },
      },
      "hybrid",
    );
    expect(ok.mode).toBe("hybrid");
    expect(ok.limit).toBe(10);
    expect(ok.weights).toEqual({ keyword: 0.6, semantic: 0.4 });

    expect(() =>
      validateReindexBody({ scholarshipIds: ["not-an-objectid"] }),
    ).toThrow(SearchValidationError);
  });
});

describe("Signed cursor validation and context binding", () => {
  const secret = "unit-test-cursor-secret";

  it("verifies valid signed cursors and rejects tampering or context mismatch", () => {
    const contextA = computeSearchContextHash({
      q: "reliance",
      resolvedMode: "keyword",
      filters: { types: ["private"] },
      sortBy: "relevance",
      sortOrder: "desc",
      actorType: "anonymous",
      actorId: null,
    });
    const contextB = computeSearchContextHash({
      q: "reliance",
      resolvedMode: "keyword",
      filters: { types: ["government"] },
      sortBy: "relevance",
      sortOrder: "desc",
      actorType: "anonymous",
      actorId: null,
    });

    const token = encodeSearchCursor(
      {
        v: 1,
        kind: "search_sequence_token",
        contextHash: contextA,
        sequenceToken: "abc123token==",
        direction: "next",
      },
      secret,
    );

    const decoded = decodeAndVerifySearchCursor(token, contextA, secret);
    expect(decoded.kind).toBe("search_sequence_token");

    // Tampered signature
    expect(() =>
      decodeAndVerifySearchCursor(`${token}tampered`, contextA, secret),
    ).toThrow(SearchValidationError);

    // Reused with different filter context
    expect(() =>
      decodeAndVerifySearchCursor(token, contextB, secret),
    ).toThrow(SearchValidationError);
  });
});

describe("Intelligent search router", () => {
  it("routes empty, ID, short keyword, and natural-language queries appropriately", () => {
    expect(decideSearchStrategy("", "auto").resolvedMode).toBe("keyword");
    expect(
      decideSearchStrategy("694a09510ea597870d1172f1", "auto").resolvedMode,
    ).toBe("keyword");
    expect(
      decideSearchStrategy('"Reliance foundation scholarship"', "auto")
        .resolvedMode,
    ).toBe("keyword");

    const shortKeyword = decideSearchStrategy("Reliance", "auto");
    expect(shortKeyword.resolvedMode).toBe("keyword");
    expect(shortKeyword.allowFuzzyFallback).toBe(true);

    const natural = decideSearchStrategy(
      "financial aid for female engineering students",
      "auto",
    );
    expect(natural.resolvedMode).toBe("hybrid");
  });
});

describe("Local semantic embedding provider and RRF fusion", () => {
  it("produces L2-normalized vectors with conceptual similarity", async () => {
    const provider = new LocalSemanticEmbeddingProvider(384);
    const queryVec = await provider.embed(
      "financial aid for women studying engineering college",
    );
    const matchVec = await provider.embed(
      "Title: Girls B.Tech Engineering Merit Scholarship Category: All About: Financial assistance and tuition waiver for female undergraduate technology students",
    );
    const unrelatedVec = await provider.embed(
      "Title: Classical Music & Cultural Heritage Grant About: Fellowship for classical vocal artists",
    );

    expect(queryVec).toHaveLength(384);
    const norm = Math.sqrt(queryVec.reduce((acc, v) => acc + v * v, 0));
    expect(norm).toBeCloseTo(1, 3);
    expect(cosineSimilarity(queryVec, matchVec)).toBeGreaterThan(
      cosineSimilarity(queryVec, unrelatedVec),
    );
    expect(l2Normalize([0, 0, 0])[0]).toBe(1);
  });

  it("fuses keyword and semantic candidates deterministically with _id tie-breaking", () => {
    const fused = fuseCandidatesRRF({
      keywordResults: [{ _id: "b" }, { _id: "a" }],
      semanticResults: [{ _id: "a" }, { _id: "c" }],
      keywordWeight: 0.6,
      semanticWeight: 0.4,
    });
    expect(fused.map((item) => item._id)).toEqual(["a", "b", "c"]);
  });
});
