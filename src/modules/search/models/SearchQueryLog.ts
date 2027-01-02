import mongoose, { type Document, type Model, Schema } from "mongoose";

export interface ISearchQueryLog extends Document {
  normalizedQuery: string;
  displayQuery: string;
  mode: "auto" | "keyword" | "fuzzy" | "semantic" | "hybrid";
  resultCount: number;
  actorType: "anonymous" | "user" | "admin";
  actorId: string | null;
  sessionHash: string | null;
  createdAt: Date;
}

const searchQueryLogSchema = new Schema<ISearchQueryLog>(
  {
    normalizedQuery: { type: String, required: true, trim: true, maxlength: 200 },
    displayQuery: { type: String, required: true, trim: true, maxlength: 200 },
    mode: {
      type: String,
      enum: ["auto", "keyword", "fuzzy", "semantic", "hybrid"],
      required: true,
    },
    resultCount: { type: Number, required: true, min: 0 },
    actorType: {
      type: String,
      enum: ["anonymous", "user", "admin"],
      required: true,
    },
    actorId: { type: String, default: null },
    sessionHash: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

searchQueryLogSchema.index(
  { actorType: 1, actorId: 1, createdAt: -1 },
  { name: "search_log_actor_recent" },
);
searchQueryLogSchema.index(
  { sessionHash: 1, createdAt: -1 },
  { name: "search_log_session_recent" },
);
searchQueryLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 90, name: "search_log_ttl_90d" },
);

export const SearchQueryLog: Model<ISearchQueryLog> =
  (mongoose.models.SearchQueryLog as Model<ISearchQueryLog> | undefined) ??
  mongoose.model<ISearchQueryLog>("SearchQueryLog", searchQueryLogSchema);
