import "dotenv/config";
import mongoose, { Types } from "mongoose";
import { getSearchConfig } from "../modules/search/config/search.config";
import { clearSearchResultCache } from "../modules/search/services/search.service";
import { EmbeddingJob } from "../modules/search/models/EmbeddingJob";
import { SearchSyncState } from "../modules/search/models/SearchSyncState";
import {
  EmbeddingWorker,
  enqueueScholarshipsForEmbedding,
  enqueueSingleScholarshipEmbedding,
} from "./embedding.worker";

const SYNC_STATE_ID = "scholarships_sync";

const RELEVANT_FIELDS = new Set([
  "title",
  "type",
  "Amount",
  "About",
  "Eligibility",
  "Benefits",
  "Region",
  "Documents",
  "Gender",
  "Category",
  "CourseCategory",
  "State",
  "Education",
  "Note",
]);

interface ChangeStreamEventLike {
  _id: Record<string, unknown>;
  operationType: "insert" | "update" | "replace" | "delete" | "invalidate" | string;
  documentKey?: { _id?: Types.ObjectId };
  fullDocument?: Record<string, unknown> | null;
  updateDescription?: {
    updatedFields?: Record<string, unknown>;
    removedFields?: string[];
  };
}

function hasRelevantFieldMutation(event: ChangeStreamEventLike): boolean {
  if (event.operationType === "insert" || event.operationType === "replace") {
    return true;
  }
  if (event.operationType !== "update") {
    return false;
  }

  const updatedKeys = Object.keys(event.updateDescription?.updatedFields ?? {});
  const removedKeys = event.updateDescription?.removedFields ?? [];
  const touched = [...updatedKeys, ...removedKeys];

  return touched.some((key) => {
    const rootField = key.split(".")[0];
    return RELEVANT_FIELDS.has(rootField);
  });
}

export class SearchSyncWorker {
  private stream: ReturnType<mongoose.Collection["watch"]> | null = null;
  private running = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly embeddingWorker: EmbeddingWorker | null;

  constructor(options?: { runInlineEmbeddingWorker?: boolean }) {
    this.embeddingWorker =
      options?.runInlineEmbeddingWorker === false
        ? null
        : new EmbeddingWorker();
  }

  private async saveResumeToken(token: Record<string, unknown>): Promise<void> {
    await SearchSyncState.findByIdAndUpdate(
      SYNC_STATE_ID,
      {
        $set: {
          resumeToken: token,
          lastEventAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
  }

  async handleChangeEvent(event: ChangeStreamEventLike): Promise<void> {
    const config = getSearchConfig();
    const docId = event.documentKey?._id;

    if (event.operationType === "delete" && docId) {
      await EmbeddingJob.findOneAndUpdate(
        { collectionName: config.indexes.collectionName, documentId: docId },
        {
          $set: {
            operation: "delete",
            status: "completed",
            lockedUntil: null,
            lockOwner: null,
            completedAt: new Date(),
          },
        },
        { upsert: false },
      );
      await this.saveResumeToken(event._id);
      return;
    }

    if (
      (event.operationType === "insert" ||
        event.operationType === "update" ||
        event.operationType === "replace") &&
      docId
    ) {
      if (!hasRelevantFieldMutation(event)) {
        await this.saveResumeToken(event._id);
        return;
      }

      if (event.fullDocument) {
        clearSearchResultCache();
        const result = await enqueueSingleScholarshipEmbedding(
          event.fullDocument as unknown as Parameters<typeof enqueueSingleScholarshipEmbedding>[0],
        );
        if (result === "enqueued" && this.embeddingWorker) {
          void this.embeddingWorker.processBatch(10).catch((err) => {
            console.error("[search-sync] Inline embedding kick failed:", err);
          });
        }
      }
      await this.saveResumeToken(event._id);
    }
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    if (this.embeddingWorker) {
      this.embeddingWorker.start();
    }

    await this.openStream();
  }

  private async openStream(): Promise<void> {
    if (!this.running) return;
    const config = getSearchConfig();
    const collection = mongoose.connection.collection(config.indexes.collectionName);

    const savedState = await SearchSyncState.findById(SYNC_STATE_ID).lean();
    const pipeline = [
      {
        $match: {
          operationType: { $in: ["insert", "update", "replace", "delete"] },
        },
      },
    ];

    const watchOptions: Record<string, unknown> = {
      fullDocument: "updateLookup",
      ...(savedState?.resumeToken ? { resumeAfter: savedState.resumeToken } : {}),
    };

    try {
      this.stream = collection.watch(pipeline, watchOptions);
    } catch (error) {
      console.warn(
        "[search-sync] Could not open Change Stream with resume token; clearing token and retrying.",
        error instanceof Error ? error.message : error,
      );
      await SearchSyncState.deleteOne({ _id: SYNC_STATE_ID }).catch(() => {});
      this.stream = collection.watch(pipeline, { fullDocument: "updateLookup" });
    }

    this.stream.on("change", (event) => {
      void this.handleChangeEvent(event as unknown as ChangeStreamEventLike).catch(
        (err) => {
          console.error("[search-sync] Error processing change event:", err);
        },
      );
    });

    this.stream.on("error", (error: unknown) => {
      const err = error as { codeName?: string; message?: string };
      console.warn(
        "[search-sync] Change stream interrupted:",
        err?.message ?? "Unknown error",
      );
      if (err?.codeName === "ChangeStreamHistoryLost") {
        void SearchSyncState.deleteOne({ _id: SYNC_STATE_ID }).catch(() => {});
      }
      void this.restartStream();
    });
  }

  private async restartStream(): Promise<void> {
    if (this.stream) {
      await this.stream.close().catch(() => {});
      this.stream = null;
    }
    if (!this.running || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.openStream().catch((err) => {
        console.error("[search-sync] Reconnect failed:", err);
      });
    }, 3000);
    this.reconnectTimer.unref?.();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.stream) {
      await this.stream.close().catch(() => {});
      this.stream = null;
    }
    this.embeddingWorker?.stop();
  }
}

async function runCli(): Promise<void> {
  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) {
    throw new Error("MONGO_URL must be configured before starting search sync worker.");
  }

  await mongoose.connect(mongoUrl, {
    serverSelectionTimeoutMS: 8000,
    autoIndex: false,
  });

  if (process.argv.includes("--backfill")) {
    const summary = await enqueueScholarshipsForEmbedding();
    console.log("[search-sync] Initial backfill queued:", summary);
  }

  const syncWorker = new SearchSyncWorker({ runInlineEmbeddingWorker: true });
  await syncWorker.start();
  console.log("[search-sync] Watching MongoDB Change Stream on scholarships...");

  await new Promise<void>((resolve) => {
    const shutdown = async () => {
      await syncWorker.stop();
      await mongoose.disconnect().catch(() => {});
      resolve();
    };
    process.once("SIGINT", () => void shutdown());
    process.once("SIGTERM", () => void shutdown());
  });
}

if (require.main === module) {
  runCli().catch((error) => {
    console.error("[search-sync] Fatal error:", error);
    process.exitCode = 1;
  });
}
