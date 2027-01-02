import { getSearchConfig } from "../../../modules/search/config/search.config";

export interface AtlasSearchIndexDefinition {
  name: string;
  type: "search";
  definition: {
    mappings: {
      dynamic: boolean;
      fields: Record<string, unknown>;
    };
  };
}

/**
 * Version-controlled Atlas Search index definition for ScholarEase scholarships.
 * Maps exact identifiers, multi-analyzer text, autocomplete edgeGrams, facets, and sort tokens.
 */
export function buildRecordsSearchIndexDefinition(): AtlasSearchIndexDefinition {
  const { indexes } = getSearchConfig();

  return {
    name: indexes.searchIndexName,
    type: "search",
    definition: {
      mappings: {
        dynamic: false,
        fields: {
          _id: {
            type: "objectId",
          },
          title: [
            {
              type: "string",
              analyzer: "lucene.standard",
              multi: {
                english: {
                  type: "string",
                  analyzer: "lucene.english",
                },
              },
            },
            {
              type: "autocomplete",
              tokenization: "edgeGram",
              minGrams: 2,
              maxGrams: 20,
              foldDiacritics: true,
            },
            {
              type: "token",
              normalizer: "lowercase",
            },
          ],
          About: {
            type: "string",
            analyzer: "lucene.english",
            multi: {
              standard: {
                type: "string",
                analyzer: "lucene.standard",
              },
            },
          },
          Eligibility: {
            type: "string",
            analyzer: "lucene.english",
            multi: {
              standard: {
                type: "string",
                analyzer: "lucene.standard",
              },
            },
          },
          Benefits: {
            type: "string",
            analyzer: "lucene.english",
            multi: {
              standard: {
                type: "string",
                analyzer: "lucene.standard",
              },
            },
          },
          Documents: {
            type: "string",
            analyzer: "lucene.english",
            multi: {
              standard: {
                type: "string",
                analyzer: "lucene.standard",
              },
            },
          },
          Note: {
            type: "string",
            analyzer: "lucene.english",
            multi: {
              standard: {
                type: "string",
                analyzer: "lucene.standard",
              },
            },
          },
          ApplyLink: {
            type: "token",
            normalizer: "lowercase",
          },
          type: [
            { type: "token", normalizer: "lowercase" },
            { type: "stringFacet" },
            { type: "string", analyzer: "lucene.standard" },
          ],
          Category: [
            { type: "token", normalizer: "lowercase" },
            { type: "stringFacet" },
            { type: "string", analyzer: "lucene.standard" },
          ],
          CourseCategory: [
            { type: "token", normalizer: "lowercase" },
            { type: "stringFacet" },
            { type: "string", analyzer: "lucene.standard" },
          ],
          Education: [
            { type: "token", normalizer: "lowercase" },
            { type: "stringFacet" },
            { type: "string", analyzer: "lucene.standard" },
          ],
          Gender: [
            { type: "token", normalizer: "lowercase" },
            { type: "stringFacet" },
          ],
          State: [
            { type: "token", normalizer: "lowercase" },
            { type: "stringFacet" },
            { type: "string", analyzer: "lucene.standard" },
          ],
          Region: [
            { type: "token", normalizer: "lowercase" },
            { type: "stringFacet" },
            { type: "string", analyzer: "lucene.standard" },
            {
              type: "autocomplete",
              tokenization: "edgeGram",
              minGrams: 2,
              maxGrams: 15,
              foldDiacritics: true,
            },
          ],
          Amount: [{ type: "number" }, { type: "numberFacet" }],
          Deadline: [{ type: "date" }, { type: "dateFacet" }],
          createdAt: { type: "date" },
          updatedAt: { type: "date" },
        },
      },
    },
  };
}
