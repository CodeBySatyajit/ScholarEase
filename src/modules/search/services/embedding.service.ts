import { getSearchConfig, type EmbeddingProviderName } from "../config/search.config";
import { normalizeQueryText, tokenizeSearchQuery } from "../utils/normalization";

export interface EmbeddingProvider {
  readonly name: Exclude<EmbeddingProviderName, "auto">;
  readonly model: string;
  readonly dimensions: number;
  embed(text: string): Promise<number[]>;
}

/**
 * Curated scholarship-domain concept clusters mapping synonyms, degrees, demographics,
 * financial terms, and disciplines into dense semantic dimensions so natural-language
 * queries retain strong conceptual alignment even without external API keys.
 */
const DOMAIN_CONCEPT_CLUSTERS: ReadonlyArray<readonly string[]> = [
  ["engineering", "btech", "be", "technology", "technical", "computer", "software", "iit", "nit", "polytechnic", "stem"],
  ["medical", "mbbs", "medicine", "healthcare", "doctor", "nursing", "pharmacy", "dental", "clinical", "bds", "neet"],
  ["science", "stem", "physics", "chemistry", "mathematics", "biology", "research", "fellowship", "laboratory", "phd", "inspire"],
  ["management", "mba", "bba", "commerce", "business", "finance", "accounting", "economics", "entrepreneurship"],
  ["arts", "humanities", "literature", "social", "law", "design", "journalism", "history", "music"],
  ["female", "women", "girl", "girls", "woman", "daughter", "mahila", "lady", "stree", "kanya", "pragati"],
  ["government", "central", "state", "ministry", "national", "nsp", "public", "scheme", "yojana", "govt"],
  ["private", "corporate", "csr", "foundation", "trust", "charity", "ngo", "company", "tata", "reliance", "lic", "hdfc", "kotak"],
  ["undergraduate", "graduation", "bachelor", "bachelors", "degree", "ug", "college", "university"],
  ["postgraduate", "post", "masters", "master", "pg", "msc", "mtech", "ma", "doctoral"],
  ["school", "class", "high", "secondary", "matric", "pre", "tuition", "board", "10", "11", "12", "9", "diploma"],
  ["merit", "academic", "topper", "excellence", "marks", "percentage", "rank", "talent", "cgpa", "score"],
  ["income", "poor", "economically", "weaker", "ews", "needy", "bpl", "low", "financial", "aid", "assistance", "waiver", "fee", "fees", "tuition", "support"],
  ["minority", "muslim", "christian", "sikh", "buddhist", "jain", "parsi", "community"],
  ["sc", "st", "obc", "reserved", "backward", "scheduled", "caste", "tribe", "vjnt", "sebc", "sbc"],
  ["disability", "disabled", "handicapped", "divyang", "pwd", "special", "visual", "hearing"],
  ["international", "abroad", "foreign", "overseas", "global", "study", "travel", "visa"],
  ["hostel", "living", "stipend", "allowance", "maintenance", "books", "laptop", "equipment", "monthly", "annual"],
  ["maharashtra", "gujarat", "karnataka", "tamil", "kerala", "punjab", "rajasthan", "assam", "bengal", "delhi", "india"],
  ["sports", "athlete", "athletic", "cultural", "innovation", "startup", "agriculture", "rural", "farmer"],
];

function fnv1aHash(input: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export function l2Normalize(vector: number[]): number[] {
  let sumSq = 0;
  for (const val of vector) {
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) {
    return vector.map((_, idx) => (idx === 0 ? 1 : 0));
  }
  return vector.map((val) => Number((val / norm).toFixed(6)));
}

export class LocalSemanticEmbeddingProvider implements EmbeddingProvider {
  readonly name = "local" as const;
  readonly model: string;
  readonly dimensions: number;

  constructor(dimensions = 384, model = "scholarease-semantic-concept-v2") {
    this.dimensions = dimensions;
    this.model = model;
  }

  async embed(text: string): Promise<number[]> {
    const normalized = normalizeQueryText(text).toLowerCase();
    const tokens = tokenizeSearchQuery(normalized);
    const uniqueTokens = [...new Set(tokens)];
    const vector = new Array<number>(this.dimensions).fill(0);

    const conceptReserve = Math.min(
      DOMAIN_CONCEPT_CLUSTERS.length * 4,
      Math.floor(this.dimensions * 0.25),
    );
    const lexicalDims = Math.max(32, this.dimensions - conceptReserve);

    // 1. Project semantic concept clusters into dedicated reserved subspaces
    for (let cIdx = 0; cIdx < DOMAIN_CONCEPT_CLUSTERS.length; cIdx += 1) {
      const cluster = DOMAIN_CONCEPT_CLUSTERS[cIdx];
      let hits = 0;
      for (const term of uniqueTokens) {
        if (cluster.includes(term)) {
          hits += 1;
        } else if (term.length >= 5 && cluster.some((kw) => kw.startsWith(term) || term.startsWith(kw))) {
          hits += 0.6;
        }
      }
      if (hits > 0) {
        const weight = 3.2 * Math.log1p(hits);
        const base = (cIdx * 4) % conceptReserve;
        vector[base] += weight;
        vector[(base + 1) % conceptReserve] += weight * 0.85;
        vector[(base + 2) % conceptReserve] += weight * 0.55;
      }
    }

    // 2. Project deduplicated unigrams and bigrams into remaining dimensions
    const addFeature = (feature: string, weight: number) => {
      const h1 = fnv1aHash(feature, 2166136261);
      const h2 = fnv1aHash(feature, 2166136299);
      const idx1 = conceptReserve + (h1 % lexicalDims);
      const idx2 = conceptReserve + (h2 % lexicalDims);
      const sign1 = (h1 & 1) === 0 ? 1 : -1;
      const sign2 = (h2 & 1) === 0 ? 1 : -1;
      vector[idx1] += sign1 * weight;
      vector[idx2] += sign2 * weight * 0.55;
    };

    for (const token of uniqueTokens) {
      addFeature(`w:${token}`, 0.9);
    }
    for (let i = 0; i + 1 < tokens.length; i += 1) {
      addFeature(`bi:${tokens[i]}_${tokens[i + 1]}`, 0.65);
    }

    return l2Normalize(vector);
  }
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini" as const;
  readonly model: string;
  readonly dimensions: number;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(options: {
    apiKey: string;
    model: string;
    dimensions: number;
    timeoutMs: number;
  }) {
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.dimensions = options.dimensions;
    this.timeoutMs = options.timeoutMs;
  }

  async embed(text: string): Promise<number[]> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:embedContent?key=${encodeURIComponent(this.apiKey)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: { parts: [{ text }] },
        outputDimensionality: this.dimensions,
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Gemini embedding API failed with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      embedding?: { values?: number[] };
    };
    const values = payload.embedding?.values;
    if (!Array.isArray(values) || values.length !== this.dimensions) {
      throw new Error(
        `Gemini embedding response dimension mismatch: expected ${this.dimensions}.`,
      );
    }
    return l2Normalize(values);
  }
}

export class OpenAIEmbeddingProvider implements EmbeddingProvider {
  readonly name = "openai" as const;
  readonly model: string;
  readonly dimensions: number;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(options: {
    apiKey: string;
    model: string;
    dimensions: number;
    timeoutMs: number;
  }) {
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.dimensions = options.dimensions;
    this.timeoutMs = options.timeoutMs;
  }

  async embed(text: string): Promise<number[]> {
    const response = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        input: text,
        dimensions: this.dimensions,
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`OpenAI embedding API failed with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as {
      data?: Array<{ embedding?: number[] }>;
    };
    const values = payload.data?.[0]?.embedding;
    if (!Array.isArray(values) || values.length !== this.dimensions) {
      throw new Error(
        `OpenAI embedding response dimension mismatch: expected ${this.dimensions}.`,
      );
    }
    return l2Normalize(values);
  }
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  readonly name = "ollama" as const;
  readonly model: string;
  readonly dimensions: number;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: {
    baseUrl: string;
    model: string;
    dimensions: number;
    timeoutMs: number;
  }) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.model = options.model;
    this.dimensions = options.dimensions;
    this.timeoutMs = options.timeoutMs;
  }

  async embed(text: string): Promise<number[]> {
    const response = await fetch(`${this.baseUrl}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: this.model, input: text }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Ollama embedding API failed with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as { embeddings?: number[][] };
    const values = payload.embeddings?.[0];
    if (!Array.isArray(values) || values.length !== this.dimensions) {
      throw new Error(
        `Ollama embedding response dimension mismatch: expected ${this.dimensions}.`,
      );
    }
    return l2Normalize(values);
  }
}

export function createEmbeddingProvider(
  overrideProvider?: EmbeddingProviderName,
): EmbeddingProvider {
  const { embedding } = getSearchConfig();
  const selected = overrideProvider ?? embedding.provider;

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const ollamaUrl = process.env.OLLAMA_URL?.trim();

  if (selected === "gemini" || (selected === "auto" && geminiKey)) {
    if (!geminiKey) {
      throw new Error("GEMINI_API_KEY must be set when EMBEDDING_PROVIDER=gemini.");
    }
    return new GeminiEmbeddingProvider({
      apiKey: geminiKey,
      model: embedding.geminiModel,
      dimensions: embedding.dimensions,
      timeoutMs: embedding.requestTimeoutMs,
    });
  }

  if (selected === "openai" || (selected === "auto" && openaiKey)) {
    if (!openaiKey) {
      throw new Error("OPENAI_API_KEY must be set when EMBEDDING_PROVIDER=openai.");
    }
    return new OpenAIEmbeddingProvider({
      apiKey: openaiKey,
      model: embedding.openaiModel,
      dimensions: embedding.dimensions,
      timeoutMs: embedding.requestTimeoutMs,
    });
  }

  if (selected === "ollama" || (selected === "auto" && ollamaUrl)) {
    return new OllamaEmbeddingProvider({
      baseUrl: embedding.ollamaUrl,
      model: embedding.ollamaModel,
      dimensions: embedding.dimensions,
      timeoutMs: embedding.requestTimeoutMs,
    });
  }

  return new LocalSemanticEmbeddingProvider(
    embedding.dimensions,
    embedding.localModelName,
  );
}
