import { getSearchConfig } from "../../../modules/search/config/search.config";

export interface AtlasVectorIndexDefinition {
  name: string;
  type: "vectorSearch";
  definition: {
    fields: Array<Record<string, unknown>>;
  };
}

/**
 * Version-controlled Atlas Vector Search index definition for ScholarEase scholarships.
 * Includes filter fields so pre-filtering and authorization execute inside $vectorSearch.
 */
export function buildRecordsVectorIndexDefinition(): AtlasVectorIndexDefinition {
  const { indexes, embedding } = getSearchConfig();

  return {
    name: indexes.vectorIndexName,
    type: "vectorSearch",
    definition: {
      fields: [
        {
          type: "vector",
          path: "searchEmbedding",
          numDimensions: embedding.dimensions,
          similarity: "cosine",
        },
        { type: "filter", path: "_id" },
        { type: "filter", path: "type" },
        { type: "filter", path: "Category" },
        { type: "filter", path: "CourseCategory" },
        { type: "filter", path: "Education" },
        { type: "filter", path: "Gender" },
        { type: "filter", path: "State" },
        { type: "filter", path: "Region" },
        { type: "filter", path: "Deadline" },
        { type: "filter", path: "Amount" },
      ],
    },
  };
}
