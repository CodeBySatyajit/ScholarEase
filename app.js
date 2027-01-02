if (process.env.NODE_ENV !== "production") {
  require("dotenv").config();
}

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const passport = require("passport");
const MongoStore = require("connect-mongo").default;
const Scholarship = require("./models/scholarship.js");
const authRouter = require("./routes/auth.js");
const apiRouter = require("./routes/api.js");
const { getSearchConfig } = require("./dist/modules/search/config/search.config.js");
const { SearchSyncWorker } = require("./dist/workers/search-sync.worker.js");

require("./config/passport.js");

const app = express();
const port = Number(process.env.PORT || 3000);
const dbUrl = process.env.MONGO_URL;
const sessionSecret = process.env.SECRET;

if (!dbUrl) {
  throw new Error("MONGO_URL must be configured before starting ScholarEase.");
}
if (!sessionSecret) {
  throw new Error("SECRET must be configured before starting ScholarEase.");
}

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

async function main() {
  await mongoose.connect(dbUrl, {
    serverSelectionTimeoutMS: 5000,
    autoIndex: false,
  });

  let existingIndexes;
  try {
    existingIndexes = await Scholarship.collection.indexes();
  } catch (error) {
    if (error.code !== 26) {
      throw error;
    }
    existingIndexes = [];
  }
  const existingIndexNames = new Set(existingIndexes.map(({ name }) => name));
  const requiredIndexNames = Scholarship.schema.indexes()
    .map(([, options]) => options.name)
    .filter(Boolean);
  const missingIndexNames = requiredIndexNames.filter(
    (name) => !existingIndexNames.has(name),
  );
  if (missingIndexNames.length) {
    throw new Error(
      `Scholarship indexes are missing: ${missingIndexNames.join(", ")}. Run npm run db:ensure-indexes before starting the API.`,
    );
  }

  const store = MongoStore.create({
    client: mongoose.connection.getClient(),
    touchAfter: 24 * 60 * 60,
    crypto: { secret: sessionSecret },
  });
  store.on("error", (error) => {
    console.error("SESSION STORE ERROR", error);
  });

  app.use(
    session({
      store,
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      name: "sid",
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 1000 * 60 * 60 * 24 * 7,
      },
    }),
  );
  app.use(passport.initialize());
  app.use(passport.session());

  app.use("/", authRouter);
  app.use("/", apiRouter);

  app.use((req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    const status =
      Number.isInteger(error.status) && error.status >= 400 && error.status < 500
        ? error.status
        : 500;
    if (status >= 500) {
      console.error("Unhandled API error:", error.name || "UnknownError");
    }
    res.status(status).json({
      error: status >= 500 ? "The request could not be completed." : error.message,
    });
  });

  console.log("Connected to MongoDB");

  const searchConfig = getSearchConfig();
  let searchSyncWorker = null;
  if (searchConfig.worker.inlineEnabled) {
    searchSyncWorker = new SearchSyncWorker({ runInlineEmbeddingWorker: true });
    await searchSyncWorker.start();
    console.log("Background SearchSync & Embedding workers active.");
  }

  const server = app.listen(port, () => {
    console.log(`ScholarEase API is running on http://localhost:${port}`);
  });

  const gracefulShutdown = async () => {
    if (searchSyncWorker) {
      await searchSyncWorker.stop().catch(() => {});
    }
    server.close(() => {
      void mongoose.disconnect().finally(() => process.exit(0));
    });
  };
  process.once("SIGINT", () => void gracefulShutdown());
  process.once("SIGTERM", () => void gracefulShutdown());
}

main().catch(async (error) => {
  console.error("Unable to start ScholarEase because MongoDB is unavailable.", error);
  try {
    await mongoose.disconnect();
  } catch (disconnectError) {
    console.error("Unable to close MongoDB after startup failure.", disconnectError);
  }
  process.exitCode = 1;
});
