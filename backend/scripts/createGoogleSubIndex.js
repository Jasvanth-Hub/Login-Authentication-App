const path = require("path")
const mongoose = require("mongoose")
const dotenv = require("dotenv")

const INDEX_NAME = "googleSub_1"
const EXPECTED_CLUSTER_HOST = "cluster0.nnrbi.mongodb.net"
const INDEX_KEY = { googleSub: 1 }
const INDEX_OPTIONS = {
    unique: true,
    name: INDEX_NAME,
    partialFilterExpression: { googleSub: { $type: "string" } },
}

class SafeMigrationError extends Error {}

const isExactGoogleSubKey = (key = {}) => (
    Object.keys(key).length === 1 && key.googleSub === 1
)

const isCompatibleGoogleSubIndex = (index) => {
    if (!isExactGoogleSubKey(index.key) || index.unique !== true) return false
    if (index.sparse === true) return false
    if (index.collation && index.collation.locale !== "simple") return false

    const partial = index.partialFilterExpression
    if (!partial || Object.keys(partial).length !== 1 || !partial.googleSub) return false
    const googleSubFilter = partial.googleSub
    if (Object.keys(googleSubFilter).length !== 1) return false

    const type = googleSubFilter.$type
    return type === "string" || (Array.isArray(type) && type.length === 1 && type[0] === "string")
}

const getGoogleSubIndexStatus = (indexes) => {
    const targetIndexes = indexes.filter((index) => isExactGoogleSubKey(index.key))
    if (targetIndexes.length === 0) return { status: "absent", compatible: false }

    const compatibleIndex = targetIndexes.find(isCompatibleGoogleSubIndex)
    if (compatibleIndex && targetIndexes.length === 1) {
        return { status: "compatible", compatible: true }
    }

    return { status: "incompatible", compatible: false }
}

const countDuplicateGoogleSubs = async (collection) => {
    const rows = await collection.aggregate([
        { $match: { googleSub: { $type: "string", $ne: "" } } },
        { $group: { _id: "$googleSub", count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        {
            $group: {
                _id: null,
                groups: { $sum: 1 },
                records: { $sum: "$count" },
                extraRecords: { $sum: { $subtract: ["$count", 1] } },
            },
        },
        { $project: { _id: 0, groups: 1, records: 1, extraRecords: 1 } },
    ]).toArray()

    return rows[0] || { groups: 0, records: 0, extraRecords: 0 }
}

const inspectGoogleSubs = async (collection, databaseName) => {
    const [totalUsers, googleSubExists, missing, nullCount, empty, nonEmpty, indexes, duplicates] = await Promise.all([
        collection.countDocuments({}),
        collection.countDocuments({ googleSub: { $exists: true } }),
        collection.countDocuments({ googleSub: { $exists: false } }),
        collection.countDocuments({ $and: [{ googleSub: { $exists: true } }, { googleSub: null }] }),
        collection.countDocuments({ googleSub: "" }),
        collection.countDocuments({ googleSub: { $type: "string", $ne: "" } }),
        collection.listIndexes().toArray(),
        countDuplicateGoogleSubs(collection),
    ])
    const indexStatus = getGoogleSubIndexStatus(indexes)

    return {
        databaseName,
        totalUsers,
        googleSubExists,
        missing,
        nullCount,
        empty,
        nonEmpty,
        otherTypes: googleSubExists - nullCount - empty - nonEmpty,
        duplicateGroups: duplicates.groups || 0,
        usersInDuplicateGroups: duplicates.records || 0,
        extraDuplicateRecords: duplicates.extraRecords || 0,
        indexStatus: indexStatus.status,
        hasCompatibleIndex: indexStatus.compatible,
    }
}

const assertApplyDatabase = (databaseName) => {
    if (databaseName !== "test") {
        throw new SafeMigrationError("Migration stopped: --apply is allowed only for the test database.")
    }
}

const assertExpectedClusterUri = (mongoUri) => {
    try {
        if (typeof mongoUri !== "string" || mongoUri.length === 0) {
            throw new Error("Missing URI")
        }

        const parsedUri = new URL(mongoUri)
        if (
            parsedUri.protocol !== "mongodb+srv:" ||
            parsedUri.hostname.toLowerCase() !== EXPECTED_CLUSTER_HOST ||
            parsedUri.port !== "" ||
            parsedUri.hash !== ""
        ) {
            throw new Error("Unexpected target")
        }
    } catch (_) {
        throw new SafeMigrationError("Migration stopped: MongoDB URI is malformed, unsupported, or not the approved Cluster0 host.")
    }
}

const hasIdentifierConflicts = (report) => (
    report.duplicateGroups > 0 || report.empty > 0 || report.otherTypes > 0
)

const assertMigrationReady = (report) => {
    if (hasIdentifierConflicts(report)) {
        throw new SafeMigrationError("Migration stopped: duplicate, empty, or invalid Google identifiers require review.")
    }
    if (report.indexStatus === "incompatible") {
        throw new SafeMigrationError("Migration stopped: an incompatible googleSub index already exists.")
    }
}

const printReport = (report, output = console.log) => {
    output(`Database: ${report.databaseName}`)
    output(`Total users: ${report.totalUsers}`)
    output(`Users with googleSub field: ${report.googleSubExists}`)
    output(`Missing googleSub: ${report.missing}`)
    output(`Null googleSub: ${report.nullCount}`)
    output(`Empty googleSub: ${report.empty}`)
    output(`Non-empty string googleSub: ${report.nonEmpty}`)
    output(`Other googleSub types: ${report.otherTypes}`)
    output(`Duplicate non-empty identifier groups: ${report.duplicateGroups}`)
    output(`Users in duplicate groups: ${report.usersInDuplicateGroups}`)
    output(`Extra duplicate records: ${report.extraDuplicateRecords}`)
    output(`googleSub index status: ${report.indexStatus}`)
}

const runMigration = async ({ collection, databaseName, mongoUri, apply = false, output = console.log }) => {
    if (apply) {
        assertExpectedClusterUri(mongoUri)
        assertApplyDatabase(databaseName)
    }

    const initialReport = await inspectGoogleSubs(collection, databaseName)
    printReport(initialReport, output)

    if (!apply) {
        output("Mode: dry-run; no database changes made.")
        return { ...initialReport, applied: false }
    }

    assertMigrationReady(initialReport)
    if (initialReport.hasCompatibleIndex) {
        output("Compatible unique partial index already exists; no index changes made.")
        return { ...initialReport, applied: true, indexCreated: false }
    }

    // Re-scan immediately before index creation. MongoDB's unique index build also
    // validates uniqueness, protecting against a duplicate inserted after this scan.
    const preIndexReport = await inspectGoogleSubs(collection, databaseName)
    assertMigrationReady(preIndexReport)
    if (preIndexReport.hasCompatibleIndex) {
        output("Compatible unique partial index already exists; no index changes made.")
        return { ...preIndexReport, applied: true, indexCreated: false }
    }

    await collection.createIndex(INDEX_KEY, INDEX_OPTIONS)

    const finalReport = await inspectGoogleSubs(collection, databaseName)
    if (!finalReport.hasCompatibleIndex) {
        throw new SafeMigrationError("Migration verification failed: the intended googleSub index was not found.")
    }

    printReport(finalReport, output)
    output("Unique googleSub index created and verified.")
    return { ...finalReport, applied: true, indexCreated: true }
}

const main = async (args = process.argv.slice(2)) => {
    const unknownArgs = args.filter((arg) => arg !== "--apply")
    if (unknownArgs.length > 0 || args.filter((arg) => arg === "--apply").length > 1) {
        console.error("Usage: node scripts/createGoogleSubIndex.js [--apply]")
        process.exitCode = 2
        return
    }

    const configPath = path.resolve(__dirname, "..", "config", "config.env")
    const config = dotenv.config({ path: configPath })
    if (config.error) {
        console.error("Migration stopped: backend environment configuration could not be loaded.")
        process.exitCode = 2
        return
    }
    if (typeof process.env.MONGO_URI !== "string" || !process.env.MONGO_URI) {
        console.error("Migration stopped: database configuration is missing.")
        process.exitCode = 2
        return
    }

    try {
        // Validate the configured SRV endpoint exactly before connecting; never log it.
        assertExpectedClusterUri(process.env.MONGO_URI)
        await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false })
        const db = mongoose.connection.db
        const apply = args.includes("--apply")
        if (apply) assertApplyDatabase(db.databaseName)

        const collectionExists = await db.listCollections({ name: "users" }, { nameOnly: true }).hasNext()
        if (!collectionExists) {
            throw new SafeMigrationError("Migration stopped: User collection does not exist.")
        }

        await runMigration({
            collection: db.collection("users"),
            databaseName: db.databaseName,
            mongoUri: process.env.MONGO_URI,
            apply,
        })
    } catch (error) {
        console.error(error instanceof SafeMigrationError
            ? error.message
            : "Migration stopped: unexpected database or migration error; details withheld.")
        process.exitCode = 1
    } finally {
        await mongoose.disconnect().catch(() => {})
    }
}

if (require.main === module) main()

module.exports = {
    INDEX_KEY,
    INDEX_OPTIONS,
    assertApplyDatabase,
    assertExpectedClusterUri,
    getGoogleSubIndexStatus,
    inspectGoogleSubs,
    isCompatibleGoogleSubIndex,
    main,
    runMigration,
    SafeMigrationError,
}
