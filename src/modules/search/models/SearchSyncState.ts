import mongoose, { type Model, Schema } from "mongoose";

export interface ISearchSyncState {
  _id: string;
  resumeToken: Record<string, unknown> | null;
  lastEventAt: Date | null;
  updatedAt: Date;
}

const searchSyncStateSchema = new Schema<ISearchSyncState>(
  {
    _id: { type: String, required: true },
    resumeToken: { type: Schema.Types.Mixed, default: null },
    lastEventAt: { type: Date, default: null },
    updatedAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

export const SearchSyncState: Model<ISearchSyncState> =
  (mongoose.models.SearchSyncState as Model<ISearchSyncState> | undefined) ??
  mongoose.model<ISearchSyncState>("SearchSyncState", searchSyncStateSchema);
