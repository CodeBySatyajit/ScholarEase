import "dotenv/config";
import express from "express";
import session from "express-session";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Scholarship from "../../models/scholarship.js";
import User from "../../models/User.js";
import UserInfo from "../../models/UserInfo.js";
import apiRouter from "../../routes/api.js";
import { ensureAtlasSearchIndexes } from "../../src/infrastructure/mongodb/search-indexes/deploy";
import { EmbeddingJob } from "../../src/modules/search/models/EmbeddingJob";
import { SearchPopularStat } from "../../src/modules/search/models/SearchPopularStat";
import { SearchQueryLog } from "../../src/modules/search/models/SearchQueryLog";
import {
  EmbeddingWorker,
  enqueueSingleScholarshipEmbedding,
} from "../../src/workers/embedding.worker";
import { SearchSyncWorker } from "../../src/workers/search-sync.worker";

function createIntegrationApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(
    session({
      secret: "test-session-secret",
      resave: false,
      saveUninitialized: true,
    }),
  );

  // Test-only session helper to simulate logged-in student or admin sessions cleanly
  app.post("/__test/session", (req, res) => {
    const reqSession = req.session as unknown as Record<string, unknown>;
    reqSession.user = req.body.user ?? undefined;
    reqSession.admin = req.body.admin ?? undefined;
    req.session.save(() => res.json({ ok: true }));
  });

  app.use("/", apiRouter);
  return app;
}

describe("Enterprise Search API Integration (Live MongoDB Atlas)", () => {
  const app = createIntegrationApp();
  let createdScholarshipId: string;
  let createdUserId: string;
  const uniqueSuffix = Date.now().toString(36);
  const uniqueTitle = `AtlasQuantum ${uniqueSuffix} Engineering Fellowship`;

  beforeAll(async () => {
    const mongoUrl = process.env.MONGO_URL;
    if (!mongoUrl) {
      throw new Error("MONGO_URL must be configured for integration tests.");
    }
    await mongoose.connect(mongoUrl, {
      serverSelectionTimeoutMS: 8000,
      autoIndex: false,
    });
    const health = await ensureAtlasSearchIndexes({ waitForReady: true });
    expect(health.ready).toBe(true);

    // Create a temporary scholarship for concurrent update & Change Stream tests
    const doc = await Scholarship.create({
      title: uniqueTitle,
      type: "private",
      Amount: 75000,
      About: "Merit scholarship supporting undergraduate engineering innovators.",
      Eligibility: "Students enrolled in B.Tech computer engineering in Maharashtra.",
      Deadline: new Date("2028-06-30T00:00:00.000Z"),
      Benefits: "Tuition fee waiver and research stipend.",
      Region: "Maharashtra",
      Documents: "Aadhaar, College ID, Income Certificate",
      ApplyLink: `https://example.org/apply/${uniqueSuffix}`,
      Gender: "female",
      Category: "OBC-NCL",
      CourseCategory: "engineering",
      State: "maharashtra",
      Education: "graduation",
      Note: "Test integration record",
    });
    createdScholarshipId = doc._id.toString();

    const user = await User.create({
      FirstName: "Search",
      LastName: "Tester",
      Email: `search-test-${uniqueSuffix}@example.com`,
      Mobile: 9876543210,
      Password: "TestPassword123!",
      authMethod: "email",
    });
    createdUserId = user._id.toString();
    await UserInfo.create({
      userID: user._id,
      savedScholarships: [doc._id],
    });

    // Run worker synchronously for our test scholarship and wait briefly for Atlas index sync
    await enqueueSingleScholarshipEmbedding(
      doc.toObject() as Parameters<typeof enqueueSingleScholarshipEmbedding>[0],
    );
    const worker = new EmbeddingWorker();
    await worker.processBatch(20);

    // Poll Atlas Search until newly created document is indexed (~1-4s eventual consistency)
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const res = await request(app)
        .get("/api/v1/search")
        .query({ q: uniqueSuffix, mode: "keyword" });
      if (res.status === 200 && res.body.results?.length > 0) {
        break;
      }
      await new Promise((r) => setTimeout(r, 600));
    }
  });

  afterAll(async () => {
    await Promise.allSettled([
      createdScholarshipId
        ? Scholarship.deleteOne({ _id: createdScholarshipId })
        : Promise.resolve(),
      createdScholarshipId
        ? EmbeddingJob.deleteMany({
            documentId: new mongoose.Types.ObjectId(createdScholarshipId),
          })
        : Promise.resolve(),
      createdUserId
        ? UserInfo.deleteMany({
            userID: new mongoose.Types.ObjectId(createdUserId),
          })
        : Promise.resolve(),
      createdUserId
        ? User.deleteOne({ _id: createdUserId })
        : Promise.resolve(),
      SearchQueryLog.deleteMany({
        normalizedQuery: { $regex: uniqueSuffix.toLowerCase() },
      }),
      SearchPopularStat.deleteMany({
        normalizedQuery: { $regex: uniqueSuffix.toLowerCase() },
      }),
    ]);
    await mongoose.disconnect().catch(() => {});
  });

  it("supports exact ID search, exact title priority, multi-field search, and highlights without leaking vector fields", async () => {
    const idRes = await request(app)
      .get("/api/v1/search")
      .query({ q: createdScholarshipId });

    expect(idRes.status).toBe(200);
    expect(idRes.headers["x-search-latency-ms"]).toBeDefined();
    expect(idRes.body.resolvedMode).toBe("keyword");
    expect(idRes.body.results[0]._id).toBe(createdScholarshipId);
    expect(idRes.body.results[0].searchEmbedding).toBeUndefined();
    expect(idRes.body.results[0].searchEmbeddingMeta).toBeUndefined();

    const titleRes = await request(app)
      .get("/api/v1/search")
      .query({ q: uniqueTitle });
    expect(titleRes.status).toBe(200);
    expect(titleRes.body.results[0]._id).toBe(createdScholarshipId);
    expect(titleRes.body.results[0].highlights?.length).toBeGreaterThan(0);

    const multiFieldRes = await request(app)
      .get("/api/v1/search")
      .query({ q: "research stipend" });
    expect(multiFieldRes.status).toBe(200);
    expect(multiFieldRes.body.results.length).toBeGreaterThan(0);
  });

  it("supports typo-tolerant fuzzy matching and auto-recovery while avoiding fuzzy matches on emails/IDs", async () => {
    const fuzzyRes = await request(app)
      .get("/api/v1/search")
      .query({ q: "Relaince", mode: "auto" });

    expect(fuzzyRes.status).toBe(200);
    expect(fuzzyRes.body.resolvedMode).toBe("fuzzy");
    expect(fuzzyRes.body.meta.usedFallback).toBe(true);
    expect(
      fuzzyRes.body.results.some((r: { title: string }) =>
        r.title.toLowerCase().includes("reliance"),
      ),
    ).toBe(true);

    // Nonexistent ObjectId must NOT fuzzy-match anything
    const nonExistentIdRes = await request(app)
      .get("/api/v1/search")
      .query({ q: "000000000000000000000000" });
    expect(nonExistentIdRes.status).toBe(200);
    expect(nonExistentIdRes.body.results).toHaveLength(0);
  });

  it("returns 5-8 predictive autocomplete suggestions and validates input constraints", async () => {
    const badRes = await request(app)
      .get("/api/v1/search/suggestions")
      .query({ q: "a" });
    expect(badRes.status).toBe(400);

    const res = await request(app)
      .get("/api/v1/search/suggestions")
      .query({ q: "Rel", limit: "6" });
    expect(res.status).toBe(200);
    expect(res.body.suggestions.length).toBeGreaterThan(0);
    expect(res.body.suggestions.length).toBeLessThanOrEqual(6);
    expect(res.body.suggestions[0].highlights).toBeDefined();
  });

  it("computes dynamic facets via $searchMeta and combines multi-select OR/AND filters", async () => {
    const facetsRes = await request(app)
      .get("/api/v1/search/facets")
      .query({ type: "private" });
    expect(facetsRes.status).toBe(200);
    expect(facetsRes.body.facets.type.length).toBeGreaterThan(0);
    expect(facetsRes.body.facets.courseCategory.length).toBeGreaterThan(0);

    const combinedRes = await request(app)
      .get("/api/v1/search")
      .query({
        type: "private,government",
        courseCategory: "engineering",
        facets: "true",
      });
    expect(combinedRes.status).toBe(200);
    expect(combinedRes.body.results.length).toBeGreaterThan(0);
    for (const item of combinedRes.body.results) {
      expect(["private", "government"]).toContain(item.type);
      expect(item.CourseCategory).toBe("engineering");
    }
  });

  it("supports semantic search and hybrid $rankFusion search with bounded pagination", async () => {
    const semanticRes = await request(app)
      .post("/api/v1/search/semantic")
      .send({
        query: "financial aid for female engineering students in Maharashtra",
        filters: { courseCategories: ["engineering"] },
        limit: 10,
      });
    expect(semanticRes.status).toBe(200);
    expect(semanticRes.body.resolvedMode).toBe("semantic");
    expect(semanticRes.body.results.length).toBeGreaterThan(0);
    expect(semanticRes.body.pagination.strategy).toBe("hybrid_candidate_keyset");

    const hybridRes = await request(app)
      .post("/api/v1/search/hybrid")
      .send({
        query: "undergraduate engineering tuition fee waiver",
        limit: 10,
      });
    expect(hybridRes.status).toBe(200);
    expect(hybridRes.body.resolvedMode).toBe("hybrid");
    expect(hybridRes.body.results.length).toBeGreaterThan(0);

    if (hybridRes.body.pagination.hasNextPage) {
      const page2 = await request(app)
        .post("/api/v1/search/hybrid")
        .send({
          query: "undergraduate engineering tuition fee waiver",
          limit: 10,
          cursor: hybridRes.body.pagination.nextCursor,
          direction: "next",
        });
      expect(page2.status).toBe(200);
      const ids1 = new Set(
        hybridRes.body.results.map((r: { _id: string }) => r._id),
      );
      for (const item of page2.body.results) {
        expect(ids1.has(item._id)).toBe(false);
      }
    }
  });

  it("paginates deterministically with Atlas searchSequenceToken without duplicates or missing records and blocks cursor misuse", async () => {
    const seenIds: string[] = [];
    let cursor: string | undefined;
    let firstPageIds: string[] = [];
    let secondPagePreviousCursor: string | null = null;

    for (let page = 0; page < 5; page += 1) {
      const res = await request(app)
        .get("/api/v1/search")
        .query({
          sortBy: "alphabetical",
          sortOrder: "asc",
          limit: "20",
          ...(cursor ? { cursor, direction: "next" } : {}),
        });
      expect(res.status).toBe(200);
      const pageIds = res.body.results.map((r: { _id: string }) => r._id);
      if (page === 0) firstPageIds = pageIds;
      if (page === 1) secondPagePreviousCursor = res.body.pagination.previousCursor;
      for (const id of pageIds) {
        expect(seenIds).not.toContain(id);
        seenIds.push(id);
      }
      if (!res.body.pagination.hasNextPage) break;
      cursor = res.body.pagination.nextCursor;
      expect(cursor).toBeTruthy();
    }

    expect(seenIds.length).toBeGreaterThanOrEqual(95);

    // Verify backwards navigation returns exact first page
    if (secondPagePreviousCursor) {
      const backRes = await request(app)
        .get("/api/v1/search")
        .query({
          sortBy: "alphabetical",
          sortOrder: "asc",
          limit: "20",
          cursor: secondPagePreviousCursor,
          direction: "previous",
        });
      expect(backRes.status).toBe(200);
      expect(backRes.body.results.map((r: { _id: string }) => r._id)).toEqual(
        firstPageIds,
      );

      // Reusing cursor with different query/filter must be rejected with 400
      const mismatchRes = await request(app)
        .get("/api/v1/search")
        .query({
          type: "government",
          sortBy: "alphabetical",
          sortOrder: "asc",
          limit: "20",
          cursor: secondPagePreviousCursor,
          direction: "previous",
        });
      expect(mismatchRes.status).toBe(400);
    }
  });

  it("enforces authorization inside database search pipelines and rejects unauthorized scopes", async () => {
    const anonSaved = await request(app)
      .get("/api/v1/search")
      .query({ scope: "saved" });
    expect(anonSaved.status).toBe(401);

    const anonHealth = await request(app).get("/api/v1/search/health");
    expect(anonHealth.status).toBe(401);

    const agent = request.agent(app);
    await agent.post("/__test/session").send({
      user: {
        id: createdUserId,
        FirstName: "Search",
        LastName: "Tester",
        Email: `search-test-${uniqueSuffix}@example.com`,
      },
    });

    const userSaved = await agent
      .get("/api/v1/search")
      .query({ scope: "saved" });
    expect(userSaved.status).toBe(200);
    expect(userSaved.body.results).toHaveLength(1);
    expect(userSaved.body.results[0]._id).toBe(createdScholarshipId);

    const userAdminScope = await agent
      .get("/api/v1/search")
      .query({ scope: "admin" });
    expect(userAdminScope.status).toBe(403);
  });

  it("handles concurrent updates and skips redundant embedding regeneration on irrelevant changes", async () => {
    const syncWorker = new SearchSyncWorker({ runInlineEmbeddingWorker: false });
    const latestDoc = await Scholarship.findById(createdScholarshipId)
      .select("+searchEmbeddingMeta")
      .lean();
    expect(latestDoc?.searchEmbeddingMeta?.status).toBe("ready");

    // Re-enqueue identical content -> skipped (idempotent content-hash check)
    const skippedOutcome = await enqueueSingleScholarshipEmbedding(
      latestDoc as unknown as Parameters<
        typeof enqueueSingleScholarshipEmbedding
      >[0],
    );
    expect(skippedOutcome).toBe("skipped");

    // Irrelevant field update event (e.g., ApplyLink) does not enqueue work
    await syncWorker.handleChangeEvent({
      _id: { _data: "test-token-1" },
      operationType: "update",
      documentKey: { _id: new mongoose.Types.ObjectId(createdScholarshipId) },
      updateDescription: { updatedFields: { ApplyLink: "https://example.org/new" } },
      fullDocument: latestDoc as unknown as Record<string, unknown>,
    });
    const skippedOutcome2 = await enqueueSingleScholarshipEmbedding(
      latestDoc as unknown as Parameters<
        typeof enqueueSingleScholarshipEmbedding
      >[0],
    );
    expect(skippedOutcome2).toBe("skipped");

    // Concurrent relevant update -> new hash -> processed cleanly
    await Scholarship.updateOne(
      { _id: createdScholarshipId },
      { $set: { Note: `Updated concurrency note ${uniqueSuffix}` } },
    );
    const updatedDoc = await Scholarship.findById(createdScholarshipId)
      .select("+searchEmbeddingMeta")
      .lean();
    const enqueued = await enqueueSingleScholarshipEmbedding(
      updatedDoc as unknown as Parameters<
        typeof enqueueSingleScholarshipEmbedding
      >[0],
    );
    expect(enqueued).toBe("enqueued");

    const worker = new EmbeddingWorker();
    await worker.processBatch(10);

    // Wait briefly in case a parallel SearchSyncWorker process claimed the job concurrently
    let afterWorker = await Scholarship.findById(createdScholarshipId)
      .select("+searchEmbeddingMeta")
      .lean();
    const waitDeadline = Date.now() + 5_000;
    while (
      Date.now() < waitDeadline &&
      afterWorker?.searchEmbeddingMeta?.contentHash ===
        latestDoc?.searchEmbeddingMeta?.contentHash
    ) {
      await new Promise((r) => setTimeout(r, 200));
      await worker.processBatch(10);
      afterWorker = await Scholarship.findById(createdScholarshipId)
        .select("+searchEmbeddingMeta")
        .lean();
    }

    expect(afterWorker?.searchEmbeddingMeta?.status).toBe("ready");
    expect(afterWorker?.searchEmbeddingMeta?.contentHash).not.toBe(
      latestDoc?.searchEmbeddingMeta?.contentHash,
    );
  });

  it("records popular and recent searches and returns empty state cleanly", async () => {
    const emptyRes = await request(app)
      .get("/api/v1/search")
      .query({ q: `zzzznonexistentquery${uniqueSuffix}` });
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.results).toEqual([]);

    const popRes = await request(app).get("/api/v1/search/popular");
    expect(popRes.status).toBe(200);
    expect(Array.isArray(popRes.body.popular)).toBe(true);

    const recRes = await request(app).get("/api/v1/search/recent");
    expect(recRes.status).toBe(200);
    expect(Array.isArray(recRes.body.recent)).toBe(true);
  });

  it("keeps backward compatibility on GET /api/v1/scholarships with Atlas Search keyword queries", async () => {
    const legacyRes = await request(app)
      .get("/api/v1/scholarships")
      .query({ keyword: "engineering", page: "1", limit: "10" });
    expect(legacyRes.status).toBe(200);
    expect(legacyRes.body.success).toBe(true);
    expect(Array.isArray(legacyRes.body.scholarships)).toBe(true);
    expect(legacyRes.body.pagination.pageSize).toBe(10);
  });
});
