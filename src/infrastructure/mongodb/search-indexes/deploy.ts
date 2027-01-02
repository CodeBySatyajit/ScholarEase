import "dotenv/config";
import mongoose from "mongoose";
import { buildRecordsSearchIndexDefinition } from "./records-search.index";
import { buildRecordsVectorIndexDefinition } from "./records-vector.index";
import { getSearchConfig } from "../../../modules/search/config/search.config";
import type { IndexHealthReport } from "../../../modules/search/types/search.types";

interface RawSearchIndexInfo {
  name?: string;
  type?: string;
  status?: string;
  queryable?: boolean;
  latestDefinition?: Record<string, unknown>;
}

type IndexSpec =
  | ReturnType<typeof buildRecordsSearchIndexDefinition>
  | ReturnType<typeof buildRecordsVectorIndexDefinition>;

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
}

async function listCollectionSearchIndexes(): Promise<RawSearchIndexInfo[]> {
  const { indexes } = getSearchConfig();
  const collection = mongoose.connection.collection(indexes.collectionName);
  const cursor = collection.listSearchIndexes();
  return (await cursor.toArray()) as RawSearchIndexInfo[];
}

export async function getAtlasSearchIndexHealth(): Promise<IndexHealthReport> {
  const expectedNames = [
    buildRecordsSearchIndexDefinition(),
    buildRecordsVectorIndexDefinition(),
  ];

  let existing: RawSearchIndexInfo[] = [];
  try {
    existing = await listCollectionSearchIndexes();
  } catch {
    return {
      ready: false,
      checkedAt: new Date().toISOString(),
      indexes: expectedNames.map((spec) => ({
        name: spec.name,
        type: spec.type,
        status: "UNAVAILABLE",
        queryable: false,
        exists: false,
      })),
    };
  }

  const byName = new Map(existing.map((item) => [item.name ?? "", item]));
  const items = expectedNames.map((spec) => {
    const found = byName.get(spec.name);
    if (!found) {
      return {
        name: spec.name,
        type: spec.type,
        status: "MISSING",
        queryable: false,
        exists: false,
      };
    }
    return {
      name: spec.name,
      type: found.type ?? spec.type,
      status: found.status ?? "UNKNOWN",
      queryable: Boolean(found.queryable),
      exists: true,
    };
  });

  return {
    ready: items.every((item) => item.exists && item.queryable),
    checkedAt: new Date().toISOString(),
    indexes: items,
  };
}

export async function ensureAtlasSearchIndexes(options?: {
  waitForReady?: boolean;
  timeoutMs?: number;
  pollIntervalMs?: number;
  dryRun?: boolean;
}): Promise<IndexHealthReport> {
  const waitForReady = options?.waitForReady ?? true;
  const timeoutMs = options?.timeoutMs ?? 120_000;
  const pollIntervalMs = options?.pollIntervalMs ?? 3_000;
  const dryRun = options?.dryRun ?? false;

  const specs: IndexSpec[] = [
    buildRecordsSearchIndexDefinition(),
    buildRecordsVectorIndexDefinition(),
  ];

  if (dryRun) {
    console.log("Atlas Search & Vector Search index definitions (dry-run):");
    for (const spec of specs) {
      console.log(`- ${spec.name} (${spec.type}):`, JSON.stringify(spec.definition));
    }
    return {
      ready: false,
      checkedAt: new Date().toISOString(),
      indexes: specs.map((spec) => ({
        name: spec.name,
        type: spec.type,
        status: "DRY_RUN",
        queryable: false,
        exists: false,
      })),
    };
  }

  const { indexes } = getSearchConfig();
  const collection = mongoose.connection.collection(indexes.collectionName);
  const existing = await listCollectionSearchIndexes();
  const byName = new Map(existing.map((item) => [item.name ?? "", item]));

  for (const spec of specs) {
    const current = byName.get(spec.name);
    if (!current) {
      await collection.createSearchIndex({
        name: spec.name,
        type: spec.type,
        definition: spec.definition,
      });
      console.log(`Created Atlas ${spec.type} index "${spec.name}".`);
      continue;
    }

    const currentDef = stableStringify(current.latestDefinition ?? {});
    const targetDef = stableStringify(spec.definition);
    if (currentDef !== targetDef) {
      await collection.updateSearchIndex(spec.name, spec.definition);
      console.log(`Updated Atlas ${spec.type} index "${spec.name}".`);
    } else {
      console.log(
        `Atlas ${spec.type} index "${spec.name}" is up to date (status=${current.status}, queryable=${current.queryable}).`,
      );
    }
  }

  if (!waitForReady) {
    return getAtlasSearchIndexHealth();
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const health = await getAtlasSearchIndexHealth();
    const failed = health.indexes.find(
      (idx) => idx.status === "FAILED" || idx.status === "DOES_NOT_EXIST",
    );
    if (failed) {
      throw new Error(
        `Atlas Search index "${failed.name}" entered failure status "${failed.status}".`,
      );
    }
    if (health.ready) {
      console.log("All Atlas Search & Vector Search indexes are READY and queryable.");
      return health;
    }
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  const lastHealth = await getAtlasSearchIndexHealth();
  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for Atlas Search indexes to become queryable: ${JSON.stringify(lastHealth.indexes)}`,
  );
}

async function runCli(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const noWait = process.argv.includes("--no-wait");

  if (dryRun) {
    await ensureAtlasSearchIndexes({ dryRun: true });
    return;
  }

  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) {
    throw new Error("MONGO_URL must be configured before deploying Atlas Search indexes.");
  }

  await mongoose.connect(mongoUrl, {
    serverSelectionTimeoutMS: 8000,
    autoIndex: false,
  });

  try {
    await ensureAtlasSearchIndexes({
      waitForReady: !noWait,
      timeoutMs: 180_000,
    });
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

if (require.main === module) {
  runCli().catch((error) => {
    console.error("Failed to deploy Atlas Search indexes:", error);
    process.exitCode = 1;
  });
}
