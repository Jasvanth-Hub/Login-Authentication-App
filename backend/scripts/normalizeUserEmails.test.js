const test = require("node:test")
const assert = require("node:assert/strict")
const { runMigration } = require("./normalizeUserEmails")

const makeCollection = ({ documents = [], indexes = [] } = {}) => {
    let writes = 0
    const createdIndexes = []
    const collection = {
        documents,
        indexes,
        createdIndexes,
        get writes() { return writes },
        countDocuments: async () => documents.length,
        listIndexes: () => ({ toArray: async () => indexes }),
        find: (filter = {}, options = {}) => ({
            async *[Symbol.asyncIterator]() {
                const missingOnly = Boolean(filter.$or)
                for (const document of documents) {
                    if (missingOnly && document.emailNormalized) continue
                    const projection = options.projection || {}
                    const row = {}
                    if (projection._id) row._id = document._id
                    if (projection.email) row.email = document.email
                    if (projection.emailNormalized) row.emailNormalized = document.emailNormalized
                    yield row
                }
            },
        }),
        updateOne: async (filter, update) => {
            const document = documents.find((entry) => entry._id === filter._id)
            if (document && !document.emailNormalized) {
                document.emailNormalized = update.$set.emailNormalized
                writes += 1
                return { matchedCount: 1 }
            }
            return { matchedCount: 0 }
        },
        createIndex: async (key, indexOptions) => {
            createdIndexes.push({ key, options: indexOptions })
            indexes.push({ name: indexOptions.name, key, unique: indexOptions.unique })
            writes += 1
            return indexOptions.name
        },
    }

    return collection
}

test("dry-run reports readiness and performs no writes", async () => {
    const collection = makeCollection({
        documents: [
            { _id: "one", email: "One@example.test" },
            { _id: "two", email: "Two@example.test" },
        ],
    })
    const output = []

    const result = await runMigration({
        collection,
        output: (line) => output.push(line),
    })

    assert.equal(result.totalUsers, 2)
    assert.equal(result.missingNormalized, 2)
    assert.equal(result.safeNow, false)
    assert.equal(result.applied, false)
    assert.equal(collection.writes, 0)
    assert.ok(output.some((line) => line.includes("dry-run; no database changes made")))
})

test("dry-run reports a unique index is safe only when values are complete and collision-free", async () => {
    const collection = makeCollection({
        documents: [{ _id: "one", email: "One@example.test", emailNormalized: "one@example.test" }],
    })
    const result = await runMigration({ collection, output: () => {} })

    assert.equal(result.safeNow, true)
    assert.equal(collection.writes, 0)
})

test("apply rejects a database other than test before inspections, writes, or index creation", async () => {
    const collection = makeCollection()
    let inspections = 0
    collection.countDocuments = async () => { inspections += 1; return 0 }
    collection.listIndexes = () => ({
        toArray: async () => { inspections += 1; return [] },
    })

    await assert.rejects(
        runMigration({ collection, apply: true, databaseName: "production", output: () => {} }),
        /only for the test database/i,
    )

    assert.equal(inspections, 0)
    assert.equal(collection.writes, 0)
    assert.deepEqual(collection.createdIndexes, [])
})

test("migration detects case-insensitive collision groups without outputting email values", async () => {
    const collection = makeCollection({
        documents: [
            { _id: "one", email: "Person@Example.test" },
            { _id: "two", email: "person@example.test" },
            { _id: "three", email: "other@example.test" },
        ],
    })
    const output = []
    const result = await runMigration({ collection, output: (line) => output.push(line) })

    assert.equal(result.collisionGroups, 1)
    assert.equal(result.usersInCollisionGroups, 2)
    assert.equal(result.extraCollisionRecords, 1)
    assert.equal(output.join("\n").includes("Person@Example.test"), false)
})

test("migration collision comparison uses Unicode-aware lowercase conversion", async () => {
    const collection = makeCollection({
        documents: [
            { _id: "one", email: "Äccount@example.test" },
            { _id: "two", email: "äCCOUNT@example.test" },
        ],
    })
    const result = await runMigration({ collection, output: () => {} })

    assert.equal(result.collisionGroups, 1)
    assert.equal(result.usersInCollisionGroups, 2)
})

test("apply refuses to proceed when case-insensitive collisions exist", async () => {
    const collection = makeCollection({
        documents: [
            { _id: "one", email: "Person@Example.test" },
            { _id: "two", email: "person@example.test" },
        ],
    })

    await assert.rejects(
        runMigration({ collection, apply: true, databaseName: "test", output: () => {} }),
        /case-insensitive collisions/i,
    )
    assert.equal(collection.writes, 0)
})

test("apply refuses to proceed when normalized values disagree with source emails", async () => {
    const collection = makeCollection({
        documents: [{ _id: "one", email: "One@example.test", emailNormalized: "wrong@example.test" }],
    })

    await assert.rejects(
        runMigration({ collection, apply: true, databaseName: "test", output: () => {} }),
        /inconsistent normalized values/i,
    )
    assert.equal(collection.writes, 0)
})

test("apply refuses to modify data if an incompatible normalized index exists", async () => {
    const collection = makeCollection({
        documents: [{ _id: "one", email: "One@example.test" }],
        indexes: [{ name: "emailNormalized_1", key: { emailNormalized: 1 }, unique: false }],
    })

    await assert.rejects(
        runMigration({ collection, apply: true, databaseName: "test", output: () => {} }),
        /incompatible emailNormalized index/i,
    )
    assert.equal(collection.writes, 0)
})

test("apply backfills values, preserves source data, and creates only the intended index", async () => {
    const documents = [{ _id: "user-1", email: "Person@Example.COM", password: "untouched-hash" }]
    const indexes = [{ name: "_id_", key: { _id: 1 }, unique: true }]
    const collection = makeCollection({ documents, indexes })

    const result = await runMigration({ collection, apply: true, databaseName: "test", output: () => {} })

    assert.equal(result.applied, true)
    assert.equal(result.indexCreated, true)
    assert.equal(documents[0].email, "Person@Example.COM")
    assert.equal(documents[0].emailNormalized, "person@example.com")
    assert.equal(documents[0].password, "untouched-hash")
    assert.deepEqual(collection.createdIndexes, [{
        key: { emailNormalized: 1 },
        options: { unique: true, name: "emailNormalized_1" },
    }])
})
