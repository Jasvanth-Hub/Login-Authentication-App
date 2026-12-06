const path = require("path")
const mongoose = require("mongoose")
const dotenv = require("dotenv")
const { normalizeEmail } = require("../utils/emailNormalization")

const INDEX_NAME = "emailNormalized_1"

class SafeMigrationError extends Error {}
const MISSING_NORMALIZED_FILTER = {
    $or: [
        { emailNormalized: { $exists: false } },
        { emailNormalized: null },
        { emailNormalized: "" },
    ],
}

const inspectEmailData = async (collection) => {
    const [totalUsers, indexes] = await Promise.all([
        collection.countDocuments({}),
        collection.listIndexes().toArray(),
    ])
    const emailCounts = new Map()
    let missingNormalized = 0
    let invalidEmails = 0
    let inconsistentNormalized = 0

    // Use the same JavaScript lowercase conversion as writes. MongoDB's $toLower
    // is only fully specified for ASCII, while existing validation permits Unicode.
    for await (const user of collection.find({}, {
        projection: { email: 1, emailNormalized: 1 },
    })) {
        if (typeof user.email !== "string") {
            invalidEmails += 1
            continue
        }

        const expectedNormalized = normalizeEmail(user.email)
        const normalizedMissing = user.emailNormalized === undefined ||
            user.emailNormalized === null || user.emailNormalized === ""
        if (normalizedMissing) {
            missingNormalized += 1
        } else if (user.emailNormalized !== expectedNormalized) {
            inconsistentNormalized += 1
        }

        emailCounts.set(expectedNormalized, (emailCounts.get(expectedNormalized) || 0) + 1)
    }

    let collisionGroups = 0
    let usersInCollisionGroups = 0
    let extraCollisionRecords = 0
    for (const count of emailCounts.values()) {
        if (count > 1) {
            collisionGroups += 1
            usersInCollisionGroups += count
            extraCollisionRecords += count - 1
        }
    }

    const normalizedIndex = indexes.find((index) => (
        Object.keys(index.key || {}).length === 1 && index.key.emailNormalized === 1
    ))

    return {
        totalUsers,
        missingNormalized,
        invalidEmails,
        inconsistentNormalized,
        collisionGroups,
        usersInCollisionGroups,
        extraCollisionRecords,
        normalizedIndexExists: Boolean(normalizedIndex),
        normalizedIndexUnique: Boolean(normalizedIndex && normalizedIndex.unique),
        normalizedIndexName: normalizedIndex && normalizedIndex.name,
    }
}

const hasDataConflicts = (report) => (
    report.invalidEmails > 0 ||
    report.collisionGroups > 0 ||
    report.inconsistentNormalized > 0
)

const hasIndexConflict = (report) => report.normalizedIndexExists && !report.normalizedIndexUnique

const assertApplyDatabase = (databaseName) => {
    if (databaseName !== "test") {
        throw new SafeMigrationError("Migration stopped: --apply is allowed only for the test database.")
    }
}

const canSafelyHaveUniqueIndex = (report) => (
    report.missingNormalized === 0 &&
    !hasDataConflicts(report) &&
    !hasIndexConflict(report)
)

const printReport = (report, output = console.log) => {
    output(`Total users: ${report.totalUsers}`)
    output(`Missing emailNormalized values: ${report.missingNormalized}`)
    output(`Invalid or missing email values: ${report.invalidEmails}`)
    output(`Case-insensitive collision groups: ${report.collisionGroups}`)
    output(`Users in collision groups: ${report.usersInCollisionGroups}`)
    output(`Extra colliding records: ${report.extraCollisionRecords}`)
    output(`Inconsistent emailNormalized values: ${report.inconsistentNormalized}`)
    output(`Existing emailNormalized index: ${report.normalizedIndexExists ? "present" : "absent"}`)
    output(`Existing emailNormalized index is unique: ${report.normalizedIndexUnique ? "yes" : "no"}`)
    output(`Unique emailNormalized index safe with current data: ${canSafelyHaveUniqueIndex(report) ? "yes" : "no"}`)
}

const backfillMissingValues = async (collection) => {
    const cursor = collection.find(MISSING_NORMALIZED_FILTER, {
        projection: { _id: 1, email: 1 },
    })

    for await (const user of cursor) {
        if (typeof user.email !== "string") {
            throw new SafeMigrationError("Migration stopped: a user has a missing or invalid email.")
        }

        await collection.updateOne(
            { _id: user._id, ...MISSING_NORMALIZED_FILTER },
            { $set: { emailNormalized: normalizeEmail(user.email) } },
        )
    }
}

const runMigration = async ({ collection, apply = false, output = console.log, databaseName }) => {
    if (apply) {
        assertApplyDatabase(databaseName)
    }

    const before = await inspectEmailData(collection)
    printReport(before, output)

    if (!apply) {
        output("Mode: dry-run; no database changes made.")
        return { ...before, applied: false, safeNow: canSafelyHaveUniqueIndex(before) }
    }

    if (hasDataConflicts(before)) {
        throw new SafeMigrationError("Migration stopped: invalid emails, case-insensitive collisions, or inconsistent normalized values require review.")
    }
    if (hasIndexConflict(before)) {
        throw new SafeMigrationError("Migration stopped: an incompatible emailNormalized index already exists.")
    }

    await backfillMissingValues(collection)

    const afterBackfill = await inspectEmailData(collection)
    if (afterBackfill.missingNormalized > 0 || hasDataConflicts(afterBackfill)) {
        throw new SafeMigrationError("Migration stopped: post-backfill verification failed; no index was created.")
    }
    if (hasIndexConflict(afterBackfill)) {
        throw new SafeMigrationError("Migration stopped: an incompatible emailNormalized index exists; no index was created.")
    }

    let indexCreated = false
    if (!afterBackfill.normalizedIndexExists) {
        await collection.createIndex({ emailNormalized: 1 }, { unique: true, name: INDEX_NAME })
        indexCreated = true
    }

    const finalReport = await inspectEmailData(collection)
    if (
        finalReport.missingNormalized > 0 ||
        hasDataConflicts(finalReport) ||
        !finalReport.normalizedIndexUnique
    ) {
        throw new SafeMigrationError("Migration verification failed after index creation.")
    }

    printReport(finalReport, output)
    output(`Backfill complete. Unique index ${indexCreated ? "created" : "already present"}.`)
    return { ...finalReport, applied: true, indexCreated, safeNow: true }
}

const main = async (args = process.argv.slice(2)) => {
    const unknownArgs = args.filter((arg) => arg !== "--apply")
    if (unknownArgs.length > 0 || args.filter((arg) => arg === "--apply").length > 1) {
        console.error("Usage: node scripts/normalizeUserEmails.js [--apply]")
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
        // This script uses the raw collection and must never trigger Mongoose index creation.
        await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false })
        const db = mongoose.connection.db
        const apply = args.includes("--apply")
        if (apply) {
            assertApplyDatabase(db.databaseName)
        }
        const collectionExists = await db.listCollections({ name: "users" }, { nameOnly: true }).hasNext()
        if (!collectionExists) {
            throw new SafeMigrationError("Migration stopped: User collection does not exist.")
        }

        const collection = db.collection("users")
        await runMigration({ collection, apply, databaseName: db.databaseName })
    } catch (error) {
        console.error(error instanceof SafeMigrationError
            ? error.message
            : "Migration stopped: unexpected database or migration error; details withheld.")
        process.exitCode = 1
    } finally {
        await mongoose.disconnect().catch(() => {})
    }
}

if (require.main === module) {
    main()
}

module.exports = {
    MISSING_NORMALIZED_FILTER,
    canSafelyHaveUniqueIndex,
    inspectEmailData,
    main,
    runMigration,
    SafeMigrationError,
    assertApplyDatabase,
}
