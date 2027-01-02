import mongoose, { type Document, type Model, Schema } from "mongoose";

export interface ISearchPopularStat extends Document {
  normalizedQuery: string;
  displayQuery: string;
  count: number;
  lastResultCount: number;
  lastSearchedAt: Date;
}

const searchPopularStatSchema = new Schema<ISearchPopularStat>(
  {
    normalizedQuery: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 200,
    },
    displayQuery: { type: String, required: true, trim: true, maxlength: 200 },
    count: { type: Number, required: true, default: 1, min: 1 },
    lastResultCount: { type: Number, required: true, default: 0, min: 0 },
    lastSearchedAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false },
);

searchPopularStatSchema.index(
  { count: -1, lastSearchedAt: -1 },
  { name: "search_popular_rank" },
);

export const SearchPopularStat: Model<ISearchPopularStat> =
  (mongoose.models.SearchPopularStat as Model<ISearchPopularStat> | undefined) ??
  mongoose.model<ISearchPopularStat>("SearchPopularStat", searchPopularStatSchema);
