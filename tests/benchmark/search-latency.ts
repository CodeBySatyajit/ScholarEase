import "dotenv/config";
process.env.SEARCH_RATE_LIMIT_PER_MIN = "5000";
process.env.SUGGESTIONS_RATE_LIMIT_PER_MIN = "5000";
process.env.SEMANTIC_RATE_LIMIT_PER_MIN = "5000";

import express from "express";
import session from "express-session";
import mongoose from "mongoose";
import request from "supertest";
import apiRouter from "../../routes/api.js";

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1,
  );
  return Math.round(sorted[idx] * 100) / 100;
}

async function main() {
  const mongoUrl = process.env.MONGO_URL;
  if (!mongoUrl) throw new Error("MONGO_URL is required for latency benchmark.");

  await mongoose.connect(mongoUrl, {
    serverSelectionTimeoutMS: 8000,
    autoIndex: false,
  });

  const app = express();
  app.use(express.json());
  app.use(
    session({
      secret: "bench-secret",
      resave: false,
      saveUninitialized: false,
    }),
  );
  app.use("/", apiRouter);

  const keywordQueries = ["engineering", "reliance", "medical", "merit", "science", "scholarship"];
  let qIndex = 0;

  const scenarios: Array<{
    name: string;
    run: () => Promise<number>;
  }> = [
    {
      name: "GET /search (keyword)",
      run: async () => {
        const q = keywordQueries[qIndex++ % keywordQueries.length];
        const t0 = performance.now();
        const r = await request(app).get(`/api/v1/search?q=${q}&limit=20`);
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        return performance.now() - t0;
      },
    },
    {
      name: "GET /search (cached warm)",
      run: async () => {
        const t0 = performance.now();
        const r = await request(app).get(
          "/api/v1/search?q=scholarship&type=private&facets=true&limit=20",
        );
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        return performance.now() - t0;
      },
    },
    {
      name: "GET /search/suggestions",
      run: async () => {
        const t0 = performance.now();
        const r = await request(app).get(
          "/api/v1/search/suggestions?q=rel&limit=6",
        );
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        return performance.now() - t0;
      },
    },
    {
      name: "POST /search/semantic",
      run: async () => {
        const t0 = performance.now();
        const r = await request(app)
          .post("/api/v1/search/semantic")
          .send({
            query: "financial aid for female undergraduate engineering students",
            limit: 10,
          });
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        return performance.now() - t0;
      },
    },
    {
      name: "POST /search/hybrid",
      run: async () => {
        const t0 = performance.now();
        const r = await request(app)
          .post("/api/v1/search/hybrid")
          .send({
            query: "merit scholarship for computer science graduation",
            limit: 20,
          });
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        return performance.now() - t0;
      },
    },
  ];

  try {
    // Warmup
    for (const s of scenarios) {
      await s.run();
    }

    console.log("Running concurrent search latency benchmark (5 concurrent x 4 rounds per scenario)...");
    for (const s of scenarios) {
      const samples: number[] = [];
      for (let round = 0; round < 4; round += 1) {
        const batch = await Promise.all(
          Array.from({ length: 5 }, () => s.run()),
        );
        samples.push(...batch);
      }
      samples.sort((a, b) => a - b);
      console.log(
        `${s.name.padEnd(28)} | n=${samples.length} | p50=${percentile(samples, 50)}ms | p95=${percentile(samples, 95)}ms | p99=${percentile(samples, 99)}ms | max=${Math.round(samples[samples.length - 1] * 100) / 100}ms`,
      );
    }
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

main().catch((err) => {
  console.error("Benchmark failed:", err);
  process.exitCode = 1;
});
