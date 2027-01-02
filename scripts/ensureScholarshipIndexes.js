require("dotenv").config();

const mongoose = require("mongoose");
const Scholarship = require("../models/scholarship.js");

async function main() {
    const expectedIndexes = Scholarship.schema.indexes()
        .map(([key, options]) => ({ name: options.name, key }))
        .filter(({ name }) => Boolean(name));

    if (process.argv.includes("--dry-run")) {
        console.log("Scholarship indexes to create:");
        for (const { name, key } of expectedIndexes) {
            console.log(`${name}: ${JSON.stringify(key)}`);
        }
        return;
    }

    if (!process.env.MONGO_URL) {
        throw new Error("MONGO_URL must be configured before creating indexes.");
    }

    await mongoose.connect(process.env.MONGO_URL, {
        serverSelectionTimeoutMS: 5000,
        autoIndex: false,
    });

    await Scholarship.createIndexes();

    // Ensure legacy documents lacking createdAt have deterministic creation timestamps derived from ObjectId.
    const legacyMissingCreatedAt = await Scholarship.collection
        .find({ createdAt: { $exists: false } }, { projection: { _id: 1 } })
        .toArray();
    if (legacyMissingCreatedAt.length > 0) {
        const bulkOps = legacyMissingCreatedAt.map((doc) => ({
            updateOne: {
                filter: { _id: doc._id, createdAt: { $exists: false } },
                update: { $set: { createdAt: doc._id.getTimestamp() } },
            },
        }));
        await Scholarship.collection.bulkWrite(bulkOps, { ordered: false });
        console.log(`Backfilled createdAt for ${legacyMissingCreatedAt.length} legacy scholarship record(s).`);
    }

    const existingIndexes = await Scholarship.collection.indexes();
    const existingNames = new Set(existingIndexes.map(({ name }) => name));
    const missingIndexes = expectedIndexes.filter(({ name }) => !existingNames.has(name));
    if (missingIndexes.length) {
        throw new Error(
            `Index creation was incomplete: ${missingIndexes.map(({ name }) => name).join(", ")}.`,
        );
    }

    console.log(`Verified ${expectedIndexes.length} scholarship indexes.`);
}

main()
    .catch((error) => {
        console.error("Unable to ensure scholarship indexes.", error.name || "UnknownError");
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect().catch(() => {});
    });
