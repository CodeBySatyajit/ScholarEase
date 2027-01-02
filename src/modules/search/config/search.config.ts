export type EmbeddingProviderName = "auto" | "gemini" | "openai" | "ollama" | "local";

export interface SearchWeightsConfig {
  exactIdBoost: number;
  exactTitleBoost: number;
  titlePhraseBoost: number;
  titlePrefixBoost: number;
  titleKeywordBoost: number;
  eligibilityBoost: number;
  aboutBoost: number;
  benefitsBoost: number;
  taxonomyBoost: number;
  documentsAndNoteBoost: number;
  fuzzyTitleBoost: number;
  fuzzyDescriptionBoost: number;
  hybridKeywordWeight: number;
  hybridSemanticWeight: number;
}

export interface SearchConfig {
  indexes: {
    searchIndexName: string;
    vectorIndexName: string;
    collectionName: string;
  };
  pagination: {
    defaultLimit: number;
    maxLimit: number;
    allowedLimits: readonly number[];
    hybridMaxCandidates: number;
    vectorNumCandidatesMultiplier: number;
    vectorMinCandidates: number;
    vectorMaxCandidates: number;
  };
  autocomplete: {
    minChars: number;
    maxQueryLength: number;
    defaultLimit: number;
    minLimit: number;
    maxLimit: number;
  };
  fuzzy: {
    minTermLength: number;
    longTermThreshold: number;
    shortTermMaxEdits: 1 | 2;
    longTermMaxEdits: 1 | 2;
    prefixLength: number;
    maxExpansions: number;
    fuzzyMinScoreRatio: number;
  };
  query: {
    maxLength: number;
    naturalLanguageMinWords: number;
    defaultTimeoutMs: number;
  };
  weights: SearchWeightsConfig;
  embedding: {
    provider: EmbeddingProviderName;
    version: number;
    dimensions: number;
    localModelName: string;
    geminiModel: string;
    openaiModel: string;
    ollamaModel: string;
    ollamaUrl: string;
    maxInputChars: number;
    requestTimeoutMs: number;
  };
  worker: {
    batchSize: number;
    pollIntervalMs: number;
    lockLeaseMs: number;
    maxAttempts: number;
    baseBackoffMs: number;
    maxBackoffMs: number;
    inlineEnabled: boolean;
  };
  cache: {
    healthTtlMs: number;
    popularTtlMs: number;
    facetTtlMs: number;
  };
  rateLimit: {
    windowMs: number;
    searchMaxRequests: number;
    suggestionsMaxRequests: number;
    semanticMaxRequests: number;
  };
  cursorSecret: string;
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function envProvider(): EmbeddingProviderName {
  const raw = (process.env.EMBEDDING_PROVIDER ?? "auto").trim().toLowerCase();
  if (
    raw === "auto" ||
    raw === "gemini" ||
    raw === "openai" ||
    raw === "ollama" ||
    raw === "local"
  ) {
    return raw;
  }
  return "auto";
}

export function getSearchConfig(): SearchConfig {
  const weightScale = (name: string, fallback: number) => envNumber(name, fallback);

  const keywordWeight = envNumber("SEARCH_HYBRID_KEYWORD_WEIGHT", 0.58);
  const semanticWeight = envNumber("SEARCH_HYBRID_SEMANTIC_WEIGHT", 0.42);

  return {
    indexes: {
      searchIndexName: process.env.ATLAS_SEARCH_INDEX_NAME ?? "records_search_v1",
      vectorIndexName: process.env.ATLAS_VECTOR_INDEX_NAME ?? "records_vector_v1",
      collectionName: "scholarships",
    },
    pagination: {
      defaultLimit: 20,
      maxLimit: 100,
      allowedLimits: [10, 20, 50, 100] as const,
      hybridMaxCandidates: envNumber("SEARCH_HYBRID_MAX_CANDIDATES", 200),
      vectorNumCandidatesMultiplier: 6,
      vectorMinCandidates: 40,
      vectorMaxCandidates: 150,
    },
    autocomplete: {
      minChars: 2,
      maxQueryLength: 120,
      defaultLimit: 6,
      minLimit: 5,
      maxLimit: 8,
    },
    fuzzy: {
      minTermLength: 4,
      longTermThreshold: 7,
      shortTermMaxEdits: 1,
      longTermMaxEdits: 2,
      prefixLength: 2,
      maxExpansions: 32,
      fuzzyMinScoreRatio: 0.25,
    },
    query: {
      maxLength: 200,
      naturalLanguageMinWords: 4,
      defaultTimeoutMs: envNumber("SEARCH_QUERY_TIMEOUT_MS", 8000),
    },
    weights: {
      exactIdBoost: weightScale("SEARCH_WEIGHT_EXACT_ID", 100),
      exactTitleBoost: weightScale("SEARCH_WEIGHT_EXACT_TITLE", 40),
      titlePhraseBoost: weightScale("SEARCH_WEIGHT_TITLE_PHRASE", 18),
      titlePrefixBoost: weightScale("SEARCH_WEIGHT_TITLE_PREFIX", 14),
      titleKeywordBoost: weightScale("SEARCH_WEIGHT_TITLE_KEYWORD", 8),
      eligibilityBoost: weightScale("SEARCH_WEIGHT_ELIGIBILITY", 4),
      aboutBoost: weightScale("SEARCH_WEIGHT_ABOUT", 3),
      benefitsBoost: weightScale("SEARCH_WEIGHT_BENEFITS", 2.5),
      taxonomyBoost: weightScale("SEARCH_WEIGHT_TAXONOMY", 2),
      documentsAndNoteBoost: weightScale("SEARCH_WEIGHT_DOCS_NOTE", 1.5),
      fuzzyTitleBoost: weightScale("SEARCH_WEIGHT_FUZZY_TITLE", 1.2),
      fuzzyDescriptionBoost: weightScale("SEARCH_WEIGHT_FUZZY_DESC", 0.5),
      hybridKeywordWeight: keywordWeight,
      hybridSemanticWeight: semanticWeight,
    },
    embedding: {
      provider: envProvider(),
      version: envNumber("EMBEDDING_VERSION", 2),
      dimensions: envNumber("EMBEDDING_DIMENSIONS", 384),
      localModelName: "scholarease-semantic-concept-v2",
      geminiModel: process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001",
      openaiModel: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small",
      ollamaModel: process.env.OLLAMA_EMBEDDING_MODEL ?? "nomic-embed-text",
      ollamaUrl: process.env.OLLAMA_URL ?? "http://127.0.0.1:11434",
      maxInputChars: 4000,
      requestTimeoutMs: envNumber("EMBEDDING_TIMEOUT_MS", 10000),
    },
    worker: {
      batchSize: envNumber("EMBEDDING_WORKER_BATCH_SIZE", 20),
      pollIntervalMs: envNumber("EMBEDDING_WORKER_POLL_MS", 5000),
      lockLeaseMs: envNumber("EMBEDDING_WORKER_LOCK_MS", 60000),
      maxAttempts: envNumber("EMBEDDING_WORKER_MAX_ATTEMPTS", 5),
      baseBackoffMs: 2000,
      maxBackoffMs: 60000,
      inlineEnabled: process.env.SEARCH_INLINE_WORKER !== "false",
    },
    cache: {
      healthTtlMs: 15000,
      popularTtlMs: 30000,
      facetTtlMs: 15000,
    },
    rateLimit: {
      windowMs: 60 * 1000,
      searchMaxRequests: envNumber("SEARCH_RATE_LIMIT_PER_MIN", 120),
      suggestionsMaxRequests: envNumber("SUGGESTIONS_RATE_LIMIT_PER_MIN", 180),
      semanticMaxRequests: envNumber("SEMANTIC_RATE_LIMIT_PER_MIN", 60),
    },
    cursorSecret:
      process.env.SEARCH_CURSOR_SECRET ??
      process.env.SECRET ??
      "scholarease-search-cursor-dev-fallback",
  };
}
