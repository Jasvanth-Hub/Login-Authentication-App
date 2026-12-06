const test = require("node:test")
const assert = require("node:assert/strict")
const { normalizeEmail, findEmailConflict } = require("./emailNormalization")
const User = require("../models/User")

test("normalizes casing without trimming or rewriting the original value", () => {
    const email = "Person.Name@Example.COM"

    assert.equal(normalizeEmail(email), "person.name@example.com")
    assert.equal(email, "Person.Name@Example.COM")
})

test("normalization does not trim submitted email whitespace", () => {
    assert.equal(normalizeEmail(" Person@example.com "), " person@example.com ")
})

test("email conflict detection checks normalized records and legacy records using lowercase", async () => {
    const queries = []
    const User = {
        findOne: async (query) => { queries.push(query); return null },
        find: (query) => ({
            select: async (projection) => {
                queries.push({ query, projection })
                return [{ email: "PERSON@EXAMPLE.COM" }]
            },
        }),
    }

    const conflict = await findEmailConflict(User, "person@example.com")

    assert.equal(conflict.email, "PERSON@EXAMPLE.COM")
    assert.deepEqual(queries[0], { emailNormalized: "person@example.com" })
    assert.deepEqual(queries[1].query.$or, [
        { emailNormalized: { $exists: false } },
        { emailNormalized: null },
    ])
    assert.deepEqual(queries[1].projection, "email")
})

test("profile email conflict detection excludes the current user", async () => {
    const queries = []
    const User = {
        findOne: async (query) => { queries.push(query); return null },
        find: (query) => ({
            select: async () => { queries.push(query); return [] },
        }),
    }

    await findEmailConflict(User, "person@example.com", "current-user")

    assert.equal(queries[0]._id.$ne, "current-user")
    assert.equal(queries[1]._id.$ne, "current-user")
})

test("User schema keeps emailNormalized optional and unindexed while preserving email uniqueness", () => {
    const normalizedPath = User.schema.path("emailNormalized")
    const emailIndexes = User.schema.indexes()

    assert.equal(normalizedPath.isRequired, undefined)
    assert.equal(normalizedPath.options.select, false)
    assert.equal(emailIndexes.some(([keys]) => Object.prototype.hasOwnProperty.call(keys, "emailNormalized")), false)
    assert.equal(emailIndexes.some(([keys, options]) => keys.email === 1 && options.unique === true), true)
})
