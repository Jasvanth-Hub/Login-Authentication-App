const test = require("node:test")
const assert = require("node:assert/strict")
const { GoogleAuthError, isGoogleEmailAuthoritative, verifyGoogleIdToken } = require("./googleAuth")

const payload = (overrides = {}) => ({
    aud: "client-id",
    iss: "https://accounts.google.com",
    exp: 2_000_000_000,
    sub: "google-subject",
    email: "person@gmail.com",
    email_verified: true,
    name: "Person Name",
    ...overrides,
})

const clientFor = (tokenPayload) => ({
    verifyIdToken: async ({ idToken, audience }) => {
        assert.equal(idToken, "opaque-test-token")
        assert.equal(audience, "client-id")
        return { getPayload: () => tokenPayload }
    },
})

test("Google ID token verification returns only required identity claims", async () => {
    const result = await verifyGoogleIdToken("opaque-test-token", {
        clientId: "client-id",
        client: clientFor(payload({ picture: "https://image.example/avatar" })),
        now: 1_900_000_000_000,
    })

    assert.deepEqual(result, {
        sub: "google-subject",
        email: "person@gmail.com",
        name: "Person Name",
        hostedDomain: undefined,
    })
    assert.equal(Object.hasOwn(result, "picture"), false)
})

test("missing Google client configuration returns a safe configuration error", async () => {
    await assert.rejects(
        verifyGoogleIdToken("opaque-test-token", { clientId: " " }),
        (error) => error instanceof GoogleAuthError && error.statusCode === 503 && error.code === "GOOGLE_AUTH_NOT_CONFIGURED",
    )
})

test("verifier failures do not relay internal exception details", async () => {
    await assert.rejects(
        verifyGoogleIdToken("opaque-test-token", {
            clientId: "client-id",
            client: { verifyIdToken: async () => { throw new Error("private verifier detail") } },
        }),
        (error) => error instanceof GoogleAuthError && error.message === "Google authentication could not be verified.",
    )
})

test("invalid audience, issuer, expiry, subject, email, and verification claims are rejected", async (t) => {
    const cases = [
        ["audience", { aud: "other-client" }],
        ["issuer", { iss: "https://attacker.example" }],
        ["expiration", { exp: 1_800_000_000 }],
        ["subject", { sub: "" }],
        ["email", { email: "not-an-email" }],
        ["unverified email", { email_verified: false }],
    ]

    for (const [label, overrides] of cases) {
        await t.test(label, async () => {
            await assert.rejects(verifyGoogleIdToken("opaque-test-token", {
                clientId: "client-id",
                client: clientFor(payload(overrides)),
                now: 1_900_000_000_000,
            }), (error) => error instanceof GoogleAuthError && error.statusCode === 401)
        })
    }
})

test("Google ID tokens must be present and within the size limit", async () => {
    await assert.rejects(verifyGoogleIdToken("", { clientId: "client-id" }), { code: "GOOGLE_AUTH_FAILED" })
    await assert.rejects(verifyGoogleIdToken("x".repeat(16_385), { clientId: "client-id" }), { code: "GOOGLE_AUTH_FAILED" })
})

test("only Gmail and explicitly hosted Workspace identities are authoritative", () => {
    assert.equal(isGoogleEmailAuthoritative({ email: "person@gmail.com" }), true)
    assert.equal(isGoogleEmailAuthoritative({ email: "person@example.org", hostedDomain: "example.org" }), true)
    assert.equal(isGoogleEmailAuthoritative({ email: "person@example.org" }), false)
    assert.equal(isGoogleEmailAuthoritative({ email: "person@example.org", hostedDomain: " example.org" }), false)
})
