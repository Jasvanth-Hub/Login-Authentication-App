const test = require("node:test")
const assert = require("node:assert/strict")
const User = require("../models/User")
const cloudinary = require("cloudinary")
const controller = require("./user")

const originalFindById = User.findById
const originalDeleteOne = User.deleteOne
const originalDestroy = cloudinary.v2.uploader.destroy

const responseRecorder = () => ({
    statusCode: 200,
    body: null,
    cookies: [],
    status(code) { this.statusCode = code; return this },
    cookie(...args) { this.cookies.push(args); return this },
    json(body) { this.body = body; return this },
})

const userWithSensitiveFields = () => ({
    _id: "internal-user-id",
    __v: 4,
    name: "Person Name",
    email: "person@example.test",
    emailNormalized: "person@example.test",
    googleSub: "private-google-subject",
    password: "private-password-hash",
    resetPasswordToken: "private-reset-token-hash",
    resetPasswordExpire: new Date("2030-01-01T00:00:00.000Z"),
    avatar: {
        public_id: "private-cloudinary-id",
        url: "https://images.example.test/avatar.png",
    },
})

test.afterEach(() => {
    User.findById = originalFindById
    User.deleteOne = originalDeleteOne
    cloudinary.v2.uploader.destroy = originalDestroy
})

test("logout preserves its response envelope and returns only public user fields", async () => {
    User.findById = async () => userWithSensitiveFields()
    const res = responseRecorder()

    await controller.logOut({ user: { _id: "internal-user-id" } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.success, true)
    assert.equal(res.body.message, "Logged Out..")
    assert.deepEqual(res.body.user, {
        name: "Person Name",
        email: "person@example.test",
        avatar: { url: "https://images.example.test/avatar.png" },
        authProvider: "conflict",
    })
    assert.deepEqual(Object.keys(res.body.user).sort(), ["authProvider", "avatar", "email", "name"])
    assert.equal(res.cookies.length, 2)
    assert.equal(res.cookies[0][0], "token")
    assert.equal(res.cookies[0][2].path, "/api/v1/user")
    assert.equal(res.cookies[0][2].expires.getTime(), 0)
    assert.equal(res.cookies[1][0], "token")
    assert.equal(res.cookies[1][2].path, "/")
    assert.equal(res.cookies[1][2].expires.getTime(), 0)
})

test("account deletion clears both current and legacy authentication cookie paths", async () => {
    User.findById = async () => ({
        _id: "internal-user-id",
        name: "Person Name",
        email: "person@example.test",
        avatar: null,
        password: "private-password-hash",
    })
    User.deleteOne = async () => ({ deletedCount: 1 })
    cloudinary.v2.uploader.destroy = async () => ({ result: "not required" })
    const res = responseRecorder()

    await controller.deleteAccount({ user: { _id: "internal-user-id" } }, res)

    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.cookies.map(([, , options]) => options.path), ["/api/v1/user", "/"])
    assert.equal(res.cookies.every(([name, value, options]) => (
        name === "token" && value === null && options.domain === undefined &&
        options.expires.getTime() === 0 && options.httpOnly && options.secure && options.sameSite === "None"
    )), true)
})

test("logout preserves a null user if the account disappears before response serialization", async () => {
    User.findById = async () => null
    const res = responseRecorder()

    await controller.logOut({ user: { _id: "deleted-user-id" } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.success, true)
    assert.equal(res.body.user, null)
})

test("myProfile preserves its response envelope and excludes sensitive and internal fields", async () => {
    User.findById = async () => userWithSensitiveFields()
    const res = responseRecorder()

    await controller.myProfile({ user: { _id: "internal-user-id" } }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.success, true)
    assert.equal(res.body.message, "User loaded successfully ..")
    assert.deepEqual(res.body.user, {
        name: "Person Name",
        email: "person@example.test",
        avatar: { url: "https://images.example.test/avatar.png" },
        authProvider: "conflict",
    })
    assert.deepEqual(Object.keys(res.body.user).sort(), ["authProvider", "avatar", "email", "name"])
})

test("myProfile retains the null avatar shape expected by the frontend", async () => {
    User.findById = async () => ({
        name: "Person Name",
        email: "person@example.test",
        avatar: undefined,
        password: "private-password-hash",
    })
    const res = responseRecorder()

    await controller.myProfile({ user: { _id: "internal-user-id" } }, res)

    assert.deepEqual(res.body.user, {
        name: "Person Name",
        email: "person@example.test",
        avatar: null,
        authProvider: "password",
    })
})
