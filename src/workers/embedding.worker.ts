import "dotenv/config";
import { randomUUID } from "crypto";
import mongoose, { Types } from "mongoose";
import { getSearchConfig } from "../modules/search/config/search.config";
import { EmbeddingJob, type IEmbeddingJob } from "../modules/search/models/EmbeddingJob";
import {
  createEmbeddingProvider,
  type EmbeddingProvider,
} from "../modules/search/services/embedding.service";
import {
  buildNormalizedSearchText,
  computeContentHash,
  type SearchableScholarshipRecord,
} from "../modules/search/utils/normalization";

interface ScholarshipWithMeta extends SearchableScholarshipRecord {
  _id: Types.ObjectId;
  searchEmbeddingMeta?: {
    contentHash?: string;
    version?: number;
    status?: string;
    dimensions?: number;
  };
}

export async function enqueueSingleScholarshipEmbedding(
  doc: ScholarshipWithMeta,
  options?: { force?: boolean },
): Promise<"enqueued" | "skipped"> {
  const config = getSearchConfig();
  const normalizedText = buildNormalizedSearchText(
    doc,
    config.embedding.maxInputChars,
  );
  const contentHash = computeContentHash(
    normalizedText,
    config.embedding.version,
  );

  const meta = doc.searchEmbeddingMeta;
  const alreadyUpToDate =
    !options?.force &&
    meta?.status === "ready" &&
    meta?.version === config.embedding.version &&
    meta?.dimensions === config.embedding.dimensions &&
    meta?.contentHash === contentHash;

  if (alreadyUpToDate) {
    return "skipped";
  }

  const existingJob = await EmbeddingJob.findOne({
    collectionName: config.indexes.collectionName,
    documentId: doc._id,
  }).lean();

  if (
    !options?.force &&
    existingJob &&
    existingJob.operation === "upsert" &&
    existingJob.contentHash === contentHash &&
    existingJob.embeddingVersion === config.embedding.version &&
    (existingJob.status === "pending" || existingJob.status === "processing")
  ) {
    return "skipped";
  }

  await EmbeddingJob.findOneAndUpdate(
    {
      collectionName: config.indexes.collectionName,
      documentId: doc._id,
    },
    {
      $set: {
        operation: "upsert",
        contentHash,
        embeddingVersion: config.embedding.version,
        status: "pending",
        attempts: 0,
        maxAttempts: config.worker.maxAttempts,
        nextRunAt: new Date(),
        lockedUntil: null,
        lockOwner: null,
        lastError: null,
        completedAt: null,
      },
    },
    { upsert: true, new: true },
  );

  return "enqueued";
}

export async function enqueueScholarshipsForEmbedding(options?: {
  scholarshipIds?: string[];
  force?: boolean;
}): Promise<{ scanned: number; enqueued: number; skipped: number }> {
  const config = getSearchConfig();
  const collection = mongoose.connection.collection(config.indexes.collectionName);

  const filter: Record<string, unknown> = {};
  if (options?.scholarshipIds?.length) {
    filter._id = {
      $in: options.scholarshipIds.map((id) => new Types.ObjectId(id)),
    };
  }

  const cursor = collection.find(filter, {
    projection: {
      _id: 1,
      title: 1,
      type: 1,
      Amount: 1,
      About: 1,
      Eligibility: 1,
      Benefits: 1,
      Region: 1,
      Documents: 1,
      Gender: 1,
      Category: 1,
      CourseCategory: 1,
      State: 1,
      Education: 1,
      Note: 1,
      searchEmbeddingMeta: 1,
    },
  });

  let scanned = 0;
  let enqueued = 0;
  let skipped = 0;

  for await (const rawDoc of cursor) {
    scanned += 1;
    const outcome = await enqueueSingleScholarshipEmbedding(
      rawDoc as unknown as ScholarshipWithMeta,
      { force: options?.force },
    );
    if (outcome === "enqueued") {
      enqueued += 1;
    } else {
      skipped += 1;
    }
  }

  return { scanned, enqueued, skipped };
}

function computeBackoffDelayMs(attempt: number): number {
  const { worker } = getSearchConfig();
  const exponential = worker.baseBackoffMs * Math.pow(2, Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * 500);
  return Math.min(worker.maxBackoffMs, exponential + jitter);
}

export class EmbeddingWorker {
  private readonly workerId: string;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private processing = false;

  constructor(
    private readonly provider: EmbeddingProvider = createEmbeddingProvider(),
    workerId?: string,
  ) {
    this.workerId = workerId ?? `emb-worker-${randomUUID().slice(0, 8)}`;
  }

  private async claimNextJob(): Promise<IEmbeddingJob | null> {
    const { worker } = getSearchConfig();
    const now = new Date();
    const leaseExpiry = new Date(now.getTime() + worker.lockLeaseMs);

    return EmbeddingJob.findOneAndUpdate(
      {
        $or: [
          {
            status: { $in: ["pending", "failed"] },
            nextRunAt: { $lte: now },
            $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
          },
          {
            status: "processing",
            lockedUntil: { $lt: now },
          },
        ],
      },
      {
        $set: {
          status: "processing",
          lockedUntil: leaseExpiry,
          lockOwner: this.workerId,
        },
        $inc: { attempts: 1 },
      },
      {
        sort: { nextRunAt: 1, updatedAt: 1 },
        new: true,
      },
    );
  }

  private async processClaimedJob(job: IEmbeddingJob): Promise<void> {
    const config = getSearchConfig();
    const collection = mongoose.connection.collection(config.indexes.collectionName);

    if (job.operation === "delete") {
      await EmbeddingJob.updateOne(
        { _id: job._id, lockOwner: this.workerId },
        {
          $set: {
            status: "completed",
            lockedUntil: null,
            lockOwner: null,
            lastError: null,
            completedAt: new Date(),
          },
        },
      );
      return;
    }

    const doc = (await collection.findOne(
      { _id: job.documentId },
      {
        projection: {
          _id: 1,
          title: 1,
          type: 1,
          Amount: 1,
          About: 1,
          Eligibility: 1,
          Benefits: 1,
          Region: 1,
          Documents: 1,
          Gender: 1,
          Category: 1,
          CourseCategory: 1,
          State: 1,
          Education: 1,
          Note: 1,
          searchEmbeddingMeta: 1,
        },
      },
    )) as ScholarshipWithMeta | null;

    // Document deleted concurrently while queued
    if (!doc) {
      await EmbeddingJob.updateOne(
        { _id: job._id, lockOwner: this.workerId },
        {
          $set: {
            operation: "delete",
            status: "completed",
            lockedUntil: null,
            lockOwner: null,
            completedAt: new Date(),
          },
        },
      );
      return;
    }

    const latestNormalizedText = buildNormalizedSearchText(
      doc,
      config.embedding.maxInputChars,
    );
    const latestHash = computeContentHash(
      latestNormalizedText,
      config.embedding.version,
    );

    const meta = doc.searchEmbeddingMeta;
    const alreadyEmbedded =
      meta?.status === "ready" &&
      meta?.version === config.embedding.version &&
      meta?.dimensions === this.provider.dimensions &&
      meta?.contentHash === latestHash;

    if (alreadyEmbedded) {
      await EmbeddingJob.updateOne(
        { _id: job._id, lockOwner: this.workerId },
        {
          $set: {
            contentHash: latestHash,
            status: "completed",
            lockedUntil: null,
            lockOwner: null,
            lastError: null,
            completedAt: new Date(),
          },
        },
      );
      return;
    }

    const vector = await this.provider.embed(latestNormalizedText);

    await collection.updateOne(
      { _id: doc._id },
      {
        $set: {
          searchNormalizedText: latestNormalizedText,
          searchEmbedding: vector,
          searchEmbeddingMeta: {
            contentHash: latestHash,
            version: config.embedding.version,
            provider: this.provider.name,
            model: this.provider.model,
            dimensions: this.provider.dimensions,
            status: "ready",
            attempts: job.attempts,
            lastError: null,
            embeddedAt: new Date(),
          },
        },
      },
    );

    // Only mark completed if a newer concurrent update hasn't queued a fresh contentHash
    await EmbeddingJob.updateOne(
      {
        _id: job._id,
        lockOwner: this.workerId,
        contentHash: job.contentHash,
      },
      {
        $set: {
          contentHash: latestHash,
          status: "completed",
          lockedUntil: null,
          lockOwner: null,
          lastError: null,
          completedAt: new Date(),
        },
      },
    );
  }

  private async handleJobFailure(
    job: IEmbeddingJob,
    error: unknown,
  ): Promise<void> {
    const config = getSearchConfig();
    const message =
      error instanceof Error ? error.message.slice(0, 400) : "Unknown embedding error";
    const isDead = job.attempts >= job.maxAttempts;
    const nextRunAt = new Date(Date.now() + computeBackoffDelayMs(job.attempts));

    await Promise.all([
      EmbeddingJob.updateOne(
        { _id: job._id, lockOwner: this.workerId },
        {
          $set: {
            status: isDead ? "dead" : "failed",
            nextRunAt,
            lockedUntil: null,
            lockOwner: null,
            lastError: message,
          },
        },
      ),
      mongoose.connection.collection(config.indexes.collectionName).updateOne(
        { _id: job.documentId },
        {
          $set: {
            "searchEmbeddingMeta.status": "failed",
            "searchEmbeddingMeta.attempts": job.attempts,
            "searchEmbeddingMeta.lastError": message,
          },
        },
      ),
    ]);

    console.error(
      `[embedding-worker] Job ${job._id.toString()} (doc=${job.documentId.toString()}, attempt=${job.attempts}/${job.maxAttempts}) failed: ${message}`,
    );
  }

  async processBatch(maxJobs = getSearchConfig().worker.batchSize): Promise<number> {
    if (this.processing) return 0;
    this.processing = true;
    let processed = 0;

    try {
      while (processed < maxJobs) {
        const job = await this.claimNextJob();
        if (!job) break;

        try {
          await this.processClaimedJob(job);
          processed += 1;
        } catch (error) {
          await this.handleJobFailure(job, error);
          processed += 1;
        }
      }
      return processed;
    } finally {
      this.processing = false;
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    const { worker } = getSearchConfig();
    void this.processBatch().catch((err) => {
      console.error("[embedding-worker] Initial batch failed:", err);
    });
    this.timer = setInterval(() => {
      if (!this.running) return;
      void this.processBatch().catch((err) => {
        console.error("[embedding-worker] Poll batch failed:", err);
      });
    }, worker.pollIntervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

async function runCli(): Promise<void> {
  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) {
    throw new Error("MONGO_URL must be configured before starting embedding worker.");
  }

  await mongoose.connect(mongoUrl, {
    serverSelectionTimeoutMS: 8000,
    autoIndex: false,
  });

  const doBackfill =
    process.argv.includes("--backfill") || process.argv.includes("--reprocess");
  const force = process.argv.includes("--reprocess");
  const runOnce = process.argv.includes("--once") || doBackfill;

  try {
    if (doBackfill) {
      const enqueued = await enqueueScholarshipsForEmbedding({ force });
      console.log("[embedding-worker] Enqueue summary:", enqueued);
    }

    const worker = new EmbeddingWorker();
    if (runOnce) {
      let total = 0;
      while (true) {
        const count = await worker.processBatch(50);
        if (count === 0) break;
        total += count;
      }
      console.log(`[embedding-worker] Processed ${total} job(s).`);
      return;
    }

    worker.start();
    console.log("[embedding-worker] Running continuously...");
    await new Promise<void>((resolve) => {
      const shutdown = () => {
        worker.stop();
        resolve();
      };
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    });
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

if (require.main === module) {
  runCli().catch((error) => {
    console.error("[embedding-worker] Fatal error:", error);
    process.exitCode = 1;
  });
}
