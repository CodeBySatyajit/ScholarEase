import mongoose, { type Document, type Model, Schema, Types } from "mongoose";

export type EmbeddingJobStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "dead";

export interface IEmbeddingJob extends Document {
  collectionName: string;
  documentId: Types.ObjectId;
  operation: "upsert" | "delete";
  contentHash: string;
  embeddingVersion: number;
  status: EmbeddingJobStatus;
  attempts: number;
  maxAttempts: number;
  nextRunAt: Date;
  lockedUntil: Date | null;
  lockOwner: string | null;
  lastError: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const embeddingJobSchema = new Schema<IEmbeddingJob>(
  {
    collectionName: { type: String, required: true, default: "scholarships" },
    documentId: { type: Schema.Types.ObjectId, required: true },
    operation: {
      type: String,
      enum: ["upsert", "delete"],
      required: true,
      default: "upsert",
    },
    contentHash: { type: String, required: true },
    embeddingVersion: { type: Number, required: true },
    status: {
      type: String,
      enum: ["pending", "processing", "completed", "failed", "dead"],
      required: true,
      default: "pending",
    },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    maxAttempts: { type: Number, required: true, default: 5, min: 1 },
    nextRunAt: { type: Date, required: true, default: Date.now },
    lockedUntil: { type: Date, default: null },
    lockOwner: { type: String, default: null },
    lastError: { type: String, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

embeddingJobSchema.index(
  { collectionName: 1, documentId: 1 },
  { unique: true, name: "embedding_job_unique_doc" },
);
embeddingJobSchema.index(
  { status: 1, nextRunAt: 1, lockedUntil: 1 },
  { name: "embedding_job_claim_queue" },
);

export const EmbeddingJob: Model<IEmbeddingJob> =
  (mongoose.models.EmbeddingJob as Model<IEmbeddingJob> | undefined) ??
  mongoose.model<IEmbeddingJob>("EmbeddingJob", embeddingJobSchema);
