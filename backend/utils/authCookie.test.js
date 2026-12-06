const test = require("node:test")
const assert = require("node:assert/strict")
const express = require("express")
const {
    AUTH_COOKIE_LIFETIME_MS,
    AUTH_COOKIE_NAME,
    AUTH_COOKIE_PATH,
    AUTH_SESSION_LIFETIME_SECONDS,
    clearAuthCookie,
    getAuthCookieOptions,
    setAuthCookie,
} = require("./authCookie")

test("authentication cookie options preserve secure session behavior and route path", () => {
    const options = getAuthCookieOptions(0)
    assert.equal(options.httpOnly, true)
    assert.equal(options.sameSite, "None")
    assert.equal(options.secure, true)
    assert.equal(options.path, "/api/v1/user")
    assert.equal(options.maxAge, 30 * 24 * 60 * 60 * 1000)
    assert.equal(AUTH_COOKIE_LIFETIME_MS, AUTH_SESSION_LIFETIME_SECONDS * 1000)
    assert.equal(AUTH_SESSION_LIFETIME_SECONDS, 30 * 24 * 60 * 60)
    assert.equal(options.expires.getTime(), 30 * 24 * 60 * 60 * 1000)
})

test("setting and clearing authentication cookies use the current and legacy paths", () => {
    const calls = []
    const response = { cookie: (...args) => { calls.push(args); return response } }
    setAuthCookie(response, "opaque")
    clearAuthCookie(response)

    assert.equal(calls[0][0], AUTH_COOKIE_NAME)
    assert.equal(calls[0][2].path, AUTH_COOKIE_PATH)
    assert.equal(calls[1][0], AUTH_COOKIE_NAME)
    assert.equal(calls[1][2].path, AUTH_COOKIE_PATH)
    assert.equal(calls[1][2].expires.getTime(), 0)
    assert.equal(calls[2][0], AUTH_COOKIE_NAME)
    assert.equal(calls[2][2].path, "/")
    assert.equal(calls[2][2].expires.getTime(), 0)

    for (const [, value, options] of calls.slice(1)) {
        assert.equal(value, null)
        assert.equal(options.domain, undefined)
        assert.equal(options.httpOnly, true)
        assert.equal(options.secure, true)
        assert.equal(options.sameSite, "None")
        assert.equal(options.expires.getTime() < Date.now(), true)
    }
})

test("logout clearing emits both expired Set-Cookie headers with host-only identity", async () => {
    const app = express()
    app.get("/clear-auth", (req, res) => {
        clearAuthCookie(res)
        res.sendStatus(204)
    })
    const server = app.listen(0)

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/clear-auth`)
        const setCookieHeaders = response.headers.getSetCookie()

        assert.equal(response.status, 204)
        assert.equal(setCookieHeaders.length, 2)
        assert.equal(setCookieHeaders.some((header) => (
            /^token=/.test(header) && /Path=\/api\/v1\/user/i.test(header) &&
            /Expires=Thu, 01 Jan 1970/i.test(header) && /HttpOnly/i.test(header) &&
            /Secure/i.test(header) && /SameSite=None/i.test(header) && !/Domain=/i.test(header)
        )), true)
        assert.equal(setCookieHeaders.some((header) => (
            /^token=/.test(header) && /Path=\//i.test(header) &&
            !/Path=\/api\/v1\/user/i.test(header) && /Expires=Thu, 01 Jan 1970/i.test(header) &&
            /HttpOnly/i.test(header) && /Secure/i.test(header) &&
            /SameSite=None/i.test(header) && !/Domain=/i.test(header)
        )), true)
    } finally {
        await new Promise((resolve) => server.close(resolve))
    }
})
