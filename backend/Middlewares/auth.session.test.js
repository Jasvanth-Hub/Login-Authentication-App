const test = require("node:test")
const assert = require("node:assert/strict")
const crypto = require("crypto")
const jwt = require("jsonwebtoken")
const User = require("../models/User")
const { AUTH_SESSION_LIFETIME_SECONDS } = require("../utils/authCookie")
const { isAuthenticated } = require("./auth")

const TEST_SECRET = "temporary-middleware-test-secret"
const originalFindById = User.findById
const originalSecret = process.env.JWT_SECRET

const responseRecorder = () => ({
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
})

const signRawPayload = (payload, secret) => {
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
    const signingInput = `${header}.${body}`
    const signature = crypto.createHmac("sha256", secret).update(signingInput).digest("base64url")
    return `${signingInput}.${signature}`
}

const runMiddleware = async (token) => {
    let userLookupCount = 0
    User.findById = async (id) => {
        userLookupCount += 1
        return { _id: id }
    }
    const req = { cookies: { token } }
    const res = responseRecorder()
    let nextCalled = false

    await isAuthenticated(req, res, () => { nextCalled = true })
    return { req, res, nextCalled, userLookupCount }
}

test.beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET
})

test.afterEach(() => {
    User.findById = originalFindById
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
})

test("valid newly expiring token authenticates", async () => {
    const token = jwt.sign({ _id: "user-id" }, TEST_SECRET, { expiresIn: AUTH_SESSION_LIFETIME_SECONDS })

    const result = await runMiddleware(token)

    assert.equal(result.nextCalled, true)
    assert.equal(result.req.user._id, "user-id")
    assert.equal(result.userLookupCount, 1)
})

test("valid legacy token without exp remains accepted while within maximum age", async () => {
    const issuedAt = Math.floor(Date.now() / 1000) - AUTH_SESSION_LIFETIME_SECONDS + 60
    const token = jwt.sign({ _id: "legacy-user-id", iat: issuedAt }, TEST_SECRET)

    const result = await runMiddleware(token)

    assert.equal(result.nextCalled, true)
    assert.equal(result.req.user._id, "legacy-user-id")
})

test("expired token is rejected with the safe 401 response", async () => {
    const token = jwt.sign({ _id: "user-id" }, TEST_SECRET, { expiresIn: -1 })

    const result = await runMiddleware(token)

    assert.equal(result.nextCalled, false)
    assert.equal(result.userLookupCount, 0)
    assert.equal(result.res.statusCode, 401)
    assert.deepEqual(result.res.body, { success: false, message: "Please login first." })
})

test("legacy token older than 30 days is rejected with 401", async () => {
    const issuedAt = Math.floor(Date.now() / 1000) - AUTH_SESSION_LIFETIME_SECONDS - 1
    const token = jwt.sign({ _id: "user-id", iat: issuedAt }, TEST_SECRET)

    const result = await runMiddleware(token)

    assert.equal(result.nextCalled, false)
    assert.equal(result.userLookupCount, 0)
    assert.equal(result.res.statusCode, 401)
})

test("missing, malformed, and future issue-time claims are rejected", async (t) => {
    const now = Math.floor(Date.now() / 1000)
    const tokens = [
        jwt.sign({ _id: "user-id" }, TEST_SECRET, { noTimestamp: true }),
        signRawPayload({ _id: "user-id", iat: "invalid" }, TEST_SECRET),
        jwt.sign({ _id: "user-id", iat: now + 60 }, TEST_SECRET),
    ]

    for (const token of tokens) {
        await t.test("invalid iat rejected", async () => {
            const result = await runMiddleware(token)
            assert.equal(result.nextCalled, false)
            assert.equal(result.userLookupCount, 0)
            assert.equal(result.res.statusCode, 401)
        })
    }
})

test("invalid signatures and malformed JWTs are rejected with 401", async (t) => {
    const validToken = jwt.sign({ _id: "user-id" }, TEST_SECRET)
    const invalidSignature = `${validToken.slice(0, validToken.lastIndexOf("."))}.invalid-signature`

    for (const token of [
        jwt.sign({ _id: "user-id" }, "different-temporary-secret"),
        invalidSignature,
        "malformed-token",
    ]) {
        await t.test("invalid token rejected", async () => {
            const result = await runMiddleware(token)
            assert.equal(result.nextCalled, false)
            assert.equal(result.userLookupCount, 0)
            assert.equal(result.res.statusCode, 401)
        })
    }
})
