const test = require("node:test")
const assert = require("node:assert/strict")
const User = require("../models/User")
const cloudinary = require("cloudinary")
const googleAuth = require("../utils/googleAuth")
const controller = require("./user")

const originals = {
    findOne: User.findOne,
    find: User.find,
    findById: User.findById,
    create: User.create,
    deleteOne: User.deleteOne,
    upload: cloudinary.v2.uploader.upload,
    destroy: cloudinary.v2.uploader.destroy,
    verifyGoogleIdToken: googleAuth.verifyGoogleIdToken,
    frontendOrigin: process.env.FRONTEND_ORIGIN,
    nodeEnv: process.env.NODE_ENV,
}

const responseRecorder = () => ({
    statusCode: 200,
    body: null,
    cookies: [],
    status(code) { this.statusCode = code; return this },
    cookie(...args) { this.cookies.push(args); return this },
    json(body) { this.body = body; return this },
})

const request = (overrides = {}) => ({
    body: { credential: "opaque-test-token" },
    get: (name) => ({
        origin: "https://app.example.test",
        "x-auth-request": "google-sign-in",
    })[name.toLowerCase()],
    ...overrides,
})

const googleUser = (overrides = {}) => ({
    _id: "google-user-id",
    name: "Person Name",
    email: "person@gmail.com",
    avatar: undefined,
    generateToken: async () => "opaque-app-session",
    ...overrides,
})

const setGoogleClaims = (overrides = {}) => {
    googleAuth.verifyGoogleIdToken = async () => ({
        sub: "google-subject",
        email: "person@gmail.com",
        name: "Person Name",
        hostedDomain: undefined,
        ...overrides,
    })
}

test.beforeEach(() => {
    process.env.NODE_ENV = "test"
    process.env.FRONTEND_ORIGIN = "https://app.example.test"
})

test.afterEach(() => {
    User.findOne = originals.findOne
    User.find = originals.find
    User.findById = originals.findById
    User.create = originals.create
    User.deleteOne = originals.deleteOne
    cloudinary.v2.uploader.upload = originals.upload
    cloudinary.v2.uploader.destroy = originals.destroy
    googleAuth.verifyGoogleIdToken = originals.verifyGoogleIdToken
    if (originals.frontendOrigin === undefined) delete process.env.FRONTEND_ORIGIN
    else process.env.FRONTEND_ORIGIN = originals.frontendOrigin
    if (originals.nodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = originals.nodeEnv
})

test("Google sign-in for a linked subject issues the app cookie and returns only public fields", async () => {
    const linked = googleUser({ googleSub: "google-subject" })
    setGoogleClaims()
    User.findOne = () => ({ select: async () => linked })
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.body.user, { name: "Person Name", email: "person@gmail.com", avatar: null, authProvider: "google" })
    assert.deepEqual(Object.keys(res.body.user).sort(), ["authProvider", "avatar", "email", "name"])
    assert.equal(res.cookies[0][0], "token")
    assert.equal(res.cookies[0][1], "opaque-app-session")
    assert.equal(res.cookies[0][2].path, "/api/v1/user")
})

test("Google endpoint reports missing server configuration without disabling local login", async (t) => {
    const savedClientId = process.env.GOOGLE_CLIENT_ID
    delete process.env.GOOGLE_CLIENT_ID
    t.after(() => {
        if (savedClientId === undefined) delete process.env.GOOGLE_CLIENT_ID
        else process.env.GOOGLE_CLIENT_ID = savedClientId
    })
    googleAuth.verifyGoogleIdToken = originals.verifyGoogleIdToken
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 503)
    assert.equal(res.body.code, "GOOGLE_AUTH_NOT_CONFIGURED")
    assert.equal(res.body.message.includes("GOOGLE_CLIENT_ID"), false)
})

test("existing email/password login still returns a public user and session cookie", async () => {
    const localUser = googleUser({
        email: "person@gmail.com",
        password: "private-hash",
        matchPassword: async (candidate) => candidate === "ValidPass1!",
    })
    User.findOne = () => ({ select: async () => localUser })
    const res = responseRecorder()

    await controller.login({ body: { email: "PERSON@gmail.com", password: "ValidPass1!" } }, res)

    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.body.user, { name: "Person Name", email: "person@gmail.com", avatar: null, authProvider: "password" })
    assert.equal(res.cookies[0][2].path, "/api/v1/user")
})

test("Google sign-in creates a passwordless account without persisting the remote avatar", async () => {
    setGoogleClaims()
    const queries = []
    User.findOne = (query) => {
        queries.push(query)
        return query.googleSub
            ? { select: async () => null }
            : Promise.resolve(null)
    }
    User.find = () => ({ select: async () => [] })
    let created
    User.create = async (fields) => { created = fields; return googleUser(fields) }
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 200)
    assert.equal(created.name, "Person Name")
    assert.equal(created.emailNormalized, "person@gmail.com")
    assert.equal(created.googleSub, "google-subject")
    assert.equal(Object.hasOwn(created, "password"), false)
    assert.equal(Object.hasOwn(created, "avatar"), false)
    assert.equal(Object.hasOwn(res.body.user, "googleSub"), false)
    assert.equal(res.body.user.authProvider, "google")
    assert.deepEqual(queries.map((query) => Object.keys(query)[0]), ["googleSub", "emailNormalized"])
})

test("Google sign-in does not automatically link a password account with the same email", async () => {
    setGoogleClaims()
    let created = false
    User.findOne = (query) => query.googleSub
        ? { select: async () => null }
        : Promise.resolve({ _id: "password-account", password: "private-password-hash" })
    User.create = async () => { created = true }
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 409)
    assert.equal(res.body.code, "PASSWORD_ACCOUNT_GOOGLE_AUTH")
    assert.equal(res.body.message, "This email is already registered with a password. Please sign in with your email and password.")
    assert.equal(created, false)
})

test("Google-only account cannot use password login or password registration", async (t) => {
    const googleOnly = googleUser({ googleSub: "verified-google-subject" })
    for (const attempt of ["login", "registration"]) {
        await t.test(attempt, async () => {
            let passwordChecked = false
            let created = false
            User.findOne = () => ({ select: async () => googleOnly })
            googleOnly.matchPassword = async () => { passwordChecked = true; return true }
            User.find = () => ({ select: async () => [] })
            cloudinary.v2.uploader.upload = async () => ({ public_id: "unused", secure_url: "unused" })
            User.create = async () => { created = true }
            const res = responseRecorder()
            const req = { body: attempt === "login"
                ? { email: "Person@gmail.com", password: "ValidPass1!" }
                : { name: "Person Name", email: "Person@gmail.com", password: "ValidPass1!", avatar: "image-data" } }

            if (attempt === "login") await controller.login(req, res)
            else await controller.register(req, res)

            assert.equal(res.statusCode, 409)
            assert.equal(res.body.code, "GOOGLE_ONLY_ACCOUNT")
            assert.equal(res.body.message, "This email is registered with Google. Please sign in with Google.")
            assert.equal(passwordChecked, false)
            assert.equal(created, false)
            assert.equal(res.cookies.length, 0)
        })
    }
})

test("Google-only password login always returns Google guidance without comparing the password", async (t) => {
    const googleOnly = googleUser({ googleSub: "verified-google-subject" })
    for (const password of ["ActualGooglePass1!", "IncorrectPass2!"]) {
        await t.test(password === "ActualGooglePass1!" ? "correct-looking password" : "incorrect password", async () => {
            let passwordChecked = false
            User.findOne = () => ({ select: async () => googleOnly })
            googleOnly.matchPassword = async () => { passwordChecked = true; return false }
            const res = responseRecorder()

            await controller.login({ body: { email: "Person@gmail.com", password } }, res)

            assert.equal(res.statusCode, 409)
            assert.equal(res.body.code, "GOOGLE_ONLY_ACCOUNT")
            assert.equal(res.body.message, "This email is registered with Google. Please sign in with Google.")
            assert.equal(passwordChecked, false)
            assert.equal(res.cookies.length, 0)
        })
    }
})

test("password-based Gmail account preserves the incorrect-password response", async () => {
    let passwordChecked = false
    const passwordAccount = googleUser({
        email: "person@gmail.com",
        password: "private-hash",
        matchPassword: async () => { passwordChecked = true; return false },
    })
    User.findOne = () => ({ select: async () => passwordAccount })
    const res = responseRecorder()

    await controller.login({ body: { email: "PERSON@gmail.com", password: "WrongPass2!" } }, res)

    assert.equal(passwordChecked, true)
    assert.equal(res.statusCode, 400)
    assert.equal(res.body.message, "Incorrect password")
})

test("conflicting login credentials are rejected without password comparison", async () => {
    let passwordChecked = false
    const conflicting = googleUser({
        password: "private-hash",
        googleSub: "verified-google-subject",
        matchPassword: async () => { passwordChecked = true; return true },
    })
    User.findOne = () => ({ select: async () => conflicting })
    const res = responseRecorder()

    await controller.login({ body: { email: "person@gmail.com", password: "ValidPass1!" } }, res)

    assert.equal(passwordChecked, false)
    assert.equal(res.statusCode, 409)
    assert.equal(res.body.code, "ACCOUNT_AUTH_STATE_CONFLICT")
    assert.equal(res.cookies.length, 0)
})

test("password account email is rejected through both Google authentication entry points", async (t) => {
    for (const attempt of ["Google login", "Google registration"]) {
        await t.test(attempt, async () => {
            setGoogleClaims({ email: "PERSON@gmail.com" })
            const passwordAccount = googleUser({ email: "person@gmail.com", password: "existing-password-hash" })
            let created = false
            User.findOne = (query) => query.googleSub
                ? { select: async () => null }
                : Promise.resolve(passwordAccount)
            User.find = () => ({ select: async () => [] })
            User.create = async () => { created = true }
            const res = responseRecorder()

            await controller.googleAuth(request(), res)

            assert.equal(res.statusCode, 409)
            assert.equal(res.body.code, "PASSWORD_ACCOUNT_GOOGLE_AUTH")
            assert.equal(res.body.message, "This email is already registered with a password. Please sign in with your email and password.")
            assert.equal(created, false)
            assert.equal(res.cookies.length, 0)
        })
    }
})

test("conflicting password and Google credentials are not used to create a session", async () => {
    const conflicting = googleUser({ password: "existing-password-hash", googleSub: "google-subject" })
    setGoogleClaims()
    User.findOne = () => ({ select: async () => conflicting })
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 409)
    assert.equal(res.body.code, "ACCOUNT_AUTH_STATE_CONFLICT")
    assert.equal(res.cookies.length, 0)
})

test("non-authoritative third-party email is rejected before email conflict lookup", async () => {
    setGoogleClaims({ email: "person@example.org" })
    const queries = []
    User.findOne = (query) => {
        queries.push(query)
        return { select: async () => null }
    }
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 403)
    assert.equal(res.body.code, "GOOGLE_EMAIL_VERIFICATION_REQUIRED")
    assert.equal(queries.length, 1)
})

test("Google request must include an allowed Origin and custom header before token verification", async (t) => {
    for (const badRequest of [
        request({ get: (name) => name.toLowerCase() === "x-auth-request" ? "google-sign-in" : undefined }),
        request({ get: (name) => name.toLowerCase() === "origin" ? "https://attacker.example" : "google-sign-in" }),
    ]) {
        await t.test("origin/header rejected", async () => {
            let verified = false
            googleAuth.verifyGoogleIdToken = async () => { verified = true }
            const res = responseRecorder()
            await controller.googleAuth(badRequest, res)
            assert.equal(res.statusCode, 403)
            assert.equal(verified, false)
        })
    }
})

test("invalid Google profile name returns validation error without creating a user", async () => {
    setGoogleClaims({ name: "" })
    User.findOne = (query) => query.googleSub
        ? { select: async () => null }
        : Promise.resolve(null)
    User.find = () => ({ select: async () => [] })
    let created = false
    User.create = async () => { created = true }
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, "VALIDATION_ERROR")
    assert.equal(created, false)
})

test("duplicate googleSub creation race signs in with the account that won", async () => {
    setGoogleClaims()
    const winner = googleUser({ googleSub: "google-subject" })
    User.findOne = (query) => query.googleSub
        ? ({ select: async () => null })
        : Promise.resolve(null)
    User.find = () => ({ select: async () => [] })
    User.create = async () => {
        const error = new Error("duplicate key details are not returned")
        error.code = 11000
        throw error
    }
    const callCounts = { google: 0 }
    User.findOne = (query) => {
        if (!query.googleSub) return Promise.resolve(null)
        return { select: async () => {
            callCounts.google += 1
            return callCounts.google === 1 ? null : winner
        } }
    }
    const res = responseRecorder()

    await controller.googleAuth(request(), res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.user.email, "person@gmail.com")
})

test("avatarless Google user can update avatar without destroying a missing public ID", async () => {
    const user = {
        _id: "google-user-id",
        name: "Person Name",
        email: "person@gmail.com",
        googleSub: "google-subject",
        avatar: undefined,
        save: async () => {},
    }
    User.findById = async () => user
    cloudinary.v2.uploader.upload = async () => ({ public_id: "uploaded-avatar", secure_url: "https://image.example/avatar" })
    let destroyed = false
    cloudinary.v2.uploader.destroy = async () => { destroyed = true }
    const res = responseRecorder()

    await controller.updateProfile({ user: { _id: "google-user-id" }, body: { avatar: "image-data" } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(destroyed, false)
    assert.deepEqual(user.avatar, { public_id: "uploaded-avatar", url: "https://image.example/avatar" })
})

test("deleting avatarless Google user skips Cloudinary and does not save after deletion", async () => {
    let saved = false
    let deleted = false
    const user = {
        _id: "google-user-id",
        name: "Person Name",
        email: "person@gmail.com",
        googleSub: "google-subject",
        avatar: undefined,
        save: async () => { saved = true },
    }
    User.findById = async () => user
    User.deleteOne = async () => { deleted = true }
    let destroyed = false
    cloudinary.v2.uploader.destroy = async () => { destroyed = true }
    const res = responseRecorder()

    await controller.deleteAccount({ user: { _id: "google-user-id" } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(deleted, true)
    assert.equal(destroyed, false)
    assert.equal(saved, false)
    assert.deepEqual(res.body.user, { name: "Person Name", email: "person@gmail.com", avatar: null, authProvider: "google" })
})
