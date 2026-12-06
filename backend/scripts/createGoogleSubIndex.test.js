const test = require("node:test")
const assert = require("node:assert/strict")
const User = require("../models/User")
const {
    INDEX_KEY,
    INDEX_OPTIONS,
    assertExpectedClusterUri,
    getGoogleSubIndexStatus,
    isCompatibleGoogleSubIndex,
    runMigration,
} = require("./createGoogleSubIndex")

const validClusterUri = "mongodb+srv://test-user:test-password@cluster0.nnrbi.mongodb.net/test?retryWrites=true&w=majority"

const intendedIndex = () => ({
    name: "googleSub_1",
    key: { googleSub: 1 },
    unique: true,
    partialFilterExpression: { googleSub: { $type: "string" } },
})

const createFakeCollection = ({ documents = [], indexes = [] } = {}) => {
    const operations = []
    const createdIndexes = []
    return {
        operations,
        createdIndexes,
        indexes: [...indexes],
        countDocuments: async (filter) => {
            operations.push("count")
            if (!filter || Object.keys(filter).length === 0) return documents.length
            if (filter.googleSub && filter.googleSub.$exists === true) {
                return documents.filter((user) => Object.prototype.hasOwnProperty.call(user, "googleSub")).length
            }
            if (filter.googleSub && filter.googleSub.$exists === false) {
                return documents.filter((user) => !Object.prototype.hasOwnProperty.call(user, "googleSub")).length
            }
            if (filter.$and) {
                return documents.filter((user) => (
                    Object.prototype.hasOwnProperty.call(user, "googleSub") && user.googleSub === null
                )).length
            }
            if (filter.googleSub === "") return documents.filter((user) => user.googleSub === "").length
            if (filter.googleSub && filter.googleSub.$type === "string") {
                return documents.filter((user) => typeof user.googleSub === "string" && user.googleSub !== "").length
            }
            return 0
        },
        listIndexes: () => ({
            toArray: async () => {
                operations.push("listIndexes")
                return [...indexes]
            },
        }),
        aggregate: (pipeline) => ({
            toArray: async () => {
                operations.push("duplicateAudit")
                assert.deepEqual(pipeline[0].$match, { googleSub: { $type: "string", $ne: "" } })
                const counts = new Map()
                for (const user of documents) {
                    if (typeof user.googleSub === "string" && user.googleSub.length > 0) {
                        counts.set(user.googleSub, (counts.get(user.googleSub) || 0) + 1)
                    }
                }
                const duplicates = [...counts.values()].filter((count) => count > 1)
                if (!duplicates.length) return []
                return [{
                    groups: duplicates.length,
                    records: duplicates.reduce((sum, count) => sum + count, 0),
                    extraRecords: duplicates.reduce((sum, count) => sum + count - 1, 0),
                }]
            },
        }),
        createIndex: async (key, options) => {
            operations.push("createIndex")
            createdIndexes.push({ key, options })
            indexes.push({ name: options.name, key, unique: options.unique, partialFilterExpression: options.partialFilterExpression })
            return options.name
        },
    }
}

test("uses the intended unique partial index definition", () => {
    assert.deepEqual(INDEX_KEY, { googleSub: 1 })
    assert.deepEqual(INDEX_OPTIONS, {
        unique: true,
        name: "googleSub_1",
        partialFilterExpression: { googleSub: { $type: "string" } },
    })
})

test("accepts the exact configured Cluster0 SRV host", () => {
    assert.doesNotThrow(() => assertExpectedClusterUri(validClusterUri))
})

test("rejects a different Atlas cluster", () => {
    const otherClusterUri = "mongodb+srv://test-user:test-password@cluster1.nnrbi.mongodb.net/test"

    assert.throws(() => assertExpectedClusterUri(otherClusterUri), /not the approved Cluster0 host/i)
})

test("rejects an unrecognized hostname that only contains the cluster text", () => {
    const unrecognizedUri = "mongodb+srv://test-user:test-password@cluster0.nnrbi.mongodb.net.attacker.test/test"

    assert.throws(() => assertExpectedClusterUri(unrecognizedUri), /not the approved Cluster0 host/i)
})

test("rejects malformed and unsupported MongoDB URI formats without exposing them", () => {
    for (const uri of [
        "not a mongodb uri",
        "mongodb://test-user:test-password@cluster0.nnrbi.mongodb.net/test",
        "mongodb+srv://test-user:test-password@cluster0.nnrbi.mongodb.net:27017/test",
    ]) {
        assert.throws(() => assertExpectedClusterUri(uri), /malformed, unsupported, or not the approved/i)
    }
})

test("dry-run counts Google identifier states without exposing values or writing", async () => {
    const sensitiveIdentifier = "private-google-sub-value"
    const collection = createFakeCollection({
        documents: [
            { email: "private@example.test", password: "private-hash", googleSub: sensitiveIdentifier },
            { googleSub: null },
            { googleSub: "" },
            {},
        ],
        indexes: [{ name: "email_1", key: { email: 1 }, unique: true }],
    })
    const output = []

    const result = await runMigration({
        collection,
        databaseName: "test",
        output: (line) => output.push(line),
    })

    assert.equal(result.totalUsers, 4)
    assert.equal(result.googleSubExists, 3)
    assert.equal(result.missing, 1)
    assert.equal(result.nullCount, 1)
    assert.equal(result.empty, 1)
    assert.equal(result.nonEmpty, 1)
    assert.equal(result.duplicateGroups, 0)
    assert.equal(result.indexStatus, "absent")
    assert.ok(output.join("\n").includes("dry-run; no database changes made"))
    assert.equal(output.join("\n").includes(sensitiveIdentifier), false)
    assert.equal(output.join("\n").includes("private-hash"), false)
    assert.equal(collection.operations.includes("createIndex"), false)
    assert.deepEqual(collection.createdIndexes, [])
})

test("apply rejects a database other than test before collection operations", async () => {
    const collection = createFakeCollection()

    await assert.rejects(
        runMigration({ collection, databaseName: "production", mongoUri: validClusterUri, apply: true, output: () => {} }),
        /only for the test database/i,
    )

    assert.deepEqual(collection.operations, [])
    assert.deepEqual(collection.createdIndexes, [])
})

test("wrong Cluster0 host is rejected before any collection or index operation", async () => {
    const collection = createFakeCollection()
    const wrongHostUri = "mongodb+srv://test-user:test-password@cluster1.nnrbi.mongodb.net/test"

    await assert.rejects(
        runMigration({ collection, databaseName: "test", mongoUri: wrongHostUri, apply: true, output: () => {} }),
        /not the approved Cluster0 host/i,
    )

    assert.deepEqual(collection.operations, [])
    assert.deepEqual(collection.createdIndexes, [])
})

test("apply refuses duplicate non-empty identifiers without creating an index", async () => {
    const collection = createFakeCollection({
        documents: [{ googleSub: "duplicate-sub" }, { googleSub: "duplicate-sub" }],
    })
    const output = []

    await assert.rejects(
        runMigration({ collection, databaseName: "test", mongoUri: validClusterUri, apply: true, output: (line) => output.push(line) }),
        /duplicate, empty, or invalid/i,
    )

    assert.equal(collection.createdIndexes.length, 0)
    assert.equal(output.join("\n").includes("duplicate-sub"), false)
})

test("apply refuses empty or unexpected identifier types", async (t) => {
    for (const googleSub of ["", 42]) {
        await t.test(`rejects ${typeof googleSub} value`, async () => {
            const collection = createFakeCollection({ documents: [{ googleSub }] })
            await assert.rejects(
                runMigration({ collection, databaseName: "test", mongoUri: validClusterUri, apply: true, output: () => {} }),
                /duplicate, empty, or invalid/i,
            )
            assert.equal(collection.createdIndexes.length, 0)
        })
    }
})

test("apply creates only the intended index after a second duplicate audit", async () => {
    const collection = createFakeCollection({
        documents: [{ googleSub: "unique-sub" }, { email: "no-google@example.test" }],
        indexes: [
            { name: "_id_", key: { _id: 1 }, unique: true },
            { name: "email_1", key: { email: 1 }, unique: true },
        ],
    })

    const result = await runMigration({
        collection,
        databaseName: "test",
        mongoUri: validClusterUri,
        apply: true,
        output: () => {},
    })

    assert.equal(result.indexCreated, true)
    assert.deepEqual(collection.createdIndexes, [{ key: INDEX_KEY, options: INDEX_OPTIONS }])
    const createIndexPosition = collection.operations.indexOf("createIndex")
    const duplicateAuditPositions = collection.operations
        .map((operation, index) => operation === "duplicateAudit" ? index : -1)
        .filter((index) => index >= 0)
    assert.equal(duplicateAuditPositions.length, 3)
    assert.ok(duplicateAuditPositions[1] < createIndexPosition)
    assert.ok(createIndexPosition < duplicateAuditPositions[2])
    assert.ok(collection.indexes.some((index) => index.name === "email_1"))
})

test("an existing compatible index is accepted without creating another index", async () => {
    const collection = createFakeCollection({ indexes: [intendedIndex()] })
    const result = await runMigration({
        collection,
        databaseName: "test",
        mongoUri: validClusterUri,
        apply: true,
        output: () => {},
    })

    assert.equal(result.indexStatus, "compatible")
    assert.equal(result.indexCreated, false)
    assert.deepEqual(collection.createdIndexes, [])
})

test("incompatible googleSub indexes are detected and preserved", () => {
    const incompatible = { name: "googleSub_1", key: { googleSub: 1 }, unique: true }

    assert.equal(isCompatibleGoogleSubIndex(incompatible), false)
    assert.equal(getGoogleSubIndexStatus([incompatible]).status, "incompatible")
})

test("User schema does not declare automatic googleSub or normalized-email indexes", () => {
    const indexes = User.schema.indexes()

    assert.equal(indexes.some(([keys]) => Object.prototype.hasOwnProperty.call(keys, "googleSub")), false)
    assert.equal(indexes.some(([keys]) => Object.prototype.hasOwnProperty.call(keys, "emailNormalized")), false)
})
