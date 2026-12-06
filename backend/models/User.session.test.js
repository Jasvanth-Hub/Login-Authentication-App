const test = require("node:test")
const assert = require("node:assert/strict")
const jwt = require("jsonwebtoken")
const User = require("./User")
const { AUTH_SESSION_LIFETIME_SECONDS } = require("../utils/authCookie")

const originalSecret = process.env.JWT_SECRET

test.after(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
})

test("new application JWTs preserve the user ID payload and expire after the shared 30-day lifetime", () => {
    process.env.JWT_SECRET = "temporary-session-test-secret"
    const user = new User({ _id: "507f1f77bcf86cd799439011" })

    const token = user.generateToken()
    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    assert.deepEqual(Object.keys(decoded).sort(), ["_id", "exp", "iat"])
    assert.equal(decoded._id, "507f1f77bcf86cd799439011")
    assert.equal(decoded.exp - decoded.iat, AUTH_SESSION_LIFETIME_SECONDS)
})
