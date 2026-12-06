const test = require("node:test")
const assert = require("node:assert/strict")
const { isAllowedFrontendOrigin } = require("./frontendOrigin")

test("production accepts only the exact configured frontend origin", () => {
    const options = { frontendOrigin: "https://app.example.com", nodeEnv: "production" }
    assert.equal(isAllowedFrontendOrigin("https://app.example.com", options), true)
    assert.equal(isAllowedFrontendOrigin("https://app.example.com/", options), false)
    assert.equal(isAllowedFrontendOrigin("http://localhost:3000", options), false)
    assert.equal(isAllowedFrontendOrigin("http://localhost:3000", {
        frontendOrigin: "http://localhost:3000",
        nodeEnv: "production",
    }), false)
    assert.equal(isAllowedFrontendOrigin("http://[::1]:3000", options), false)
    assert.equal(isAllowedFrontendOrigin("http://127.0.0.2:3000", options), false)
    assert.equal(isAllowedFrontendOrigin(undefined, options), false)
})

test("development allows localhost and the configured origin", () => {
    const options = { frontendOrigin: "https://preview.example.test", nodeEnv: "development" }
    assert.equal(isAllowedFrontendOrigin("http://localhost:3000", options), true)
    assert.equal(isAllowedFrontendOrigin("http://127.0.0.1:3000", options), true)
    assert.equal(isAllowedFrontendOrigin("https://preview.example.test", options), true)
    assert.equal(isAllowedFrontendOrigin("https://untrusted.example.test", options), false)
})
