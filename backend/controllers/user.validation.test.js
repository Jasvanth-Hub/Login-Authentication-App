const test = require("node:test")
const assert = require("node:assert/strict")
const User = require("../models/User")
const cloudinary = require("cloudinary")
const controller = require("./user")

const originalFindOne = User.findOne
const originalFind = User.find
const originalFindById = User.findById
const originalCreate = User.create
const originalUpload = cloudinary.v2.uploader.upload
const originalDestroy = cloudinary.v2.uploader.destroy

const responseRecorder = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code
        return this
    },
    cookie() {
        return this
    },
    json(body) {
        this.body = body
        return this
    },
})

test.afterEach(() => {
    User.findOne = originalFindOne
    User.find = originalFind
    User.findById = originalFindById
    User.create = originalCreate
    cloudinary.v2.uploader.upload = originalUpload
    cloudinary.v2.uploader.destroy = originalDestroy
})

test("registration rejects invalid input before querying or uploading", async () => {
    let queried = false
    let uploaded = false
    User.findOne = async () => { queried = true }
    cloudinary.v2.uploader.upload = async () => { uploaded = true }
    const res = responseRecorder()

    await controller.register({ body: { name: "Name2", email: "person@example.com", password: "Abcdef1!", avatar: "image" } }, res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, "VALIDATION_ERROR")
    assert.match(res.body.message, /name/i)
    assert.equal(queried, false)
    assert.equal(uploaded, false)
})

test("registration preserves submitted email casing and stores its normalized counterpart", async () => {
    let query
    let createdUser
    User.findOne = async (candidateQuery) => { query = candidateQuery; return null }
    User.find = () => ({ select: async () => [] })
    User.create = async (fields) => {
        createdUser = fields
        return {
            ...fields,
            generateToken: async () => "test-token",
        }
    }
    cloudinary.v2.uploader.upload = async () => ({ public_id: "avatar-id", secure_url: "avatar-url" })
    const res = responseRecorder()

    await controller.register({
        body: {
            name: "Person Name",
            email: "Person.Name@Example.COM",
            password: "ValidPass1!",
            avatar: "avatar-data",
        },
    }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(createdUser.email, "Person.Name@Example.COM")
    assert.equal(createdUser.emailNormalized, "person.name@example.com")
    assert.equal(res.body.user.email, "Person.Name@Example.COM")
    assert.equal(query.emailNormalized, "person.name@example.com")
})

test("registration safely maps a normalized-email duplicate-key error to conflict", async () => {
    User.findOne = async () => null
    User.find = () => ({ select: async () => [] })
    User.create = async () => {
        const error = new Error("duplicate")
        error.code = 11000
        error.keyPattern = { emailNormalized: 1 }
        throw error
    }
    cloudinary.v2.uploader.upload = async () => ({ public_id: "avatar-id", secure_url: "avatar-url" })
    const res = responseRecorder()

    await controller.register({
        body: {
            name: "Person Name",
            email: "Person@example.com",
            password: "ValidPass1!",
            avatar: "avatar-data",
        },
    }, res)

    assert.equal(res.statusCode, 409)
    assert.equal(res.body.code, "EMAIL_ALREADY_EXISTS")
})

test("registration rejects invalid email and weak password before account lookup", async (t) => {
    for (const [email, password, expectedMessage] of [
        ["person @example.com", "Abcdef1!", /whitespace/i],
        ["person@example.com", "abcdefg1!", /uppercase/i],
    ]) {
        await t.test(expectedMessage.toString(), async () => {
            let queried = false
            User.findOne = async () => { queried = true }
            const res = responseRecorder()

            await controller.register({ body: { name: "Mary Jane", email, password, avatar: "image" } }, res)

            assert.equal(res.statusCode, 400)
            assert.equal(res.body.code, "VALIDATION_ERROR")
            assert.match(res.body.message, expectedMessage)
            assert.equal(queried, false)
        })
    }
})

test("login checks account type before rejecting a weak password and never compares it", async () => {
    let queried = false
    let passwordCompared = false
    const user = {
        password: "private-hash",
        matchPassword: async () => { passwordCompared = true; return false },
    }
    User.findOne = () => {
        queried = true
        return { select: async () => user }
    }
    const res = responseRecorder()

    await controller.login({ body: { email: "person@example.com", password: "weak" } }, res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, "VALIDATION_ERROR")
    assert.match(res.body.message, /8 characters/i)
    assert.equal(queried, true)
    assert.equal(passwordCompared, false)
})

test("profile update rejects an invalid name without loading or saving a user", async () => {
    let loaded = false
    let saved = false
    User.findById = async () => {
        loaded = true
        return { save: async () => { saved = true } }
    }
    const res = responseRecorder()

    await controller.updateProfile({
        user: { _id: "user-id" },
        body: { name: "Name!", email: "person@example.com" },
    }, res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, "VALIDATION_ERROR")
    assert.equal(loaded, false)
    assert.equal(saved, false)
})

test("profile update rejects email whitespace before loading the user", async () => {
    let loaded = false
    User.findById = async () => { loaded = true }
    const res = responseRecorder()

    await controller.updateProfile({
        user: { _id: "user-id" },
        body: { email: " person@example.com" },
    }, res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, "VALIDATION_ERROR")
    assert.match(res.body.message, /whitespace/i)
    assert.equal(loaded, false)
})

test("profile email update checks duplicates and stores normalized email while preserving casing", async () => {
    const user = {
        _id: "current-user",
        name: "Person Name",
        email: "person@gmail.com",
        password: "stored-password-hash",
        emailNormalized: "person@gmail.com",
        save: async () => {},
    }
    let query
    User.findById = async () => user
    User.findOne = async (candidateQuery) => { query = candidateQuery; return null }
    User.find = () => ({ select: async () => [] })
    const res = responseRecorder()

    await controller.updateProfile({
        user: { _id: "current-user" },
        body: { email: "New.Address@Example.COM" },
    }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(user.email, "New.Address@Example.COM")
    assert.equal(user.emailNormalized, "new.address@example.com")
    assert.equal(query.emailNormalized, "new.address@example.com")
    assert.equal(query._id.$ne, "current-user")
    assert.equal(res.body.user.email, "New.Address@Example.COM")
    assert.equal(res.body.user.authProvider, "password")
})

test("profile email update refuses a case-insensitive duplicate without saving", async () => {
    let saved = false
    const user = {
        _id: "current-user",
        name: "Person Name",
        email: "person@example.com",
        password: "stored-password-hash",
        save: async () => { saved = true },
    }
    User.findById = async () => user
    User.findOne = async () => ({ _id: "another-user" })
    const res = responseRecorder()

    await controller.updateProfile({
        user: { _id: "current-user" },
        body: { email: "PERSON@example.com" },
    }, res)

    assert.equal(res.statusCode, 409)
    assert.equal(res.body.code, "EMAIL_ALREADY_EXISTS")
    assert.equal(saved, false)
    assert.equal(user.email, "person@example.com")
})

test("Google-only profile update rejects email changes before changing or saving the account", async () => {
    let saved = false
    let duplicateLookup = false
    const user = {
        _id: "google-user",
        name: "Person Name",
        email: "person@gmail.com",
        googleSub: "verified-google-subject",
        save: async () => { saved = true },
    }
    User.findById = async () => user
    User.findOne = async () => { duplicateLookup = true; return null }
    const res = responseRecorder()

    await controller.updateProfile({
        user: { _id: "google-user" },
        body: { email: "new-address@example.com", name: "Changed Name" },
    }, res)

    assert.equal(res.statusCode, 403)
    assert.equal(res.body.code, "GOOGLE_ONLY_EMAIL_CHANGE")
    assert.equal(res.body.message, "Google accounts cannot change their application email here. Please manage your email through your Google Account.")
    assert.equal(user.email, "person@gmail.com")
    assert.equal(user.name, "Person Name")
    assert.equal(saved, false)
    assert.equal(duplicateLookup, false)
})

test("Google-only profile can keep its email while updating its name", async () => {
    let saved = false
    const user = {
        _id: "google-user",
        name: "Person Name",
        email: "person@gmail.com",
        googleSub: "verified-google-subject",
        save: async () => { saved = true },
    }
    User.findById = async () => user
    const res = responseRecorder()

    await controller.updateProfile({
        user: { _id: "google-user" },
        body: { email: "person@gmail.com", name: "Updated Name" },
    }, res)

    assert.equal(res.statusCode, 200)
    assert.equal(user.email, "person@gmail.com")
    assert.equal(user.name, "Updated Name")
    assert.equal(saved, true)
    assert.equal(res.body.user.authProvider, "google")
})

test("password change rejects a weak new password before account lookup", async () => {
    let loaded = false
    User.findById = async () => { loaded = true }
    const res = responseRecorder()

    await controller.updatePassword({
        user: { _id: "user-id" },
        body: { oldPassword: "CurrentExact1!", newPassword: "weak" },
    }, res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, "VALIDATION_ERROR")
    assert.match(res.body.message, /8 characters/i)
    assert.equal(loaded, false)
})

test("password change keeps bcrypt current-password verification and saves valid new password", async () => {
    const compared = []
    let saved = false
    const user = {
        password: "stored-password-hash",
        matchPassword: async (candidate) => {
            compared.push(candidate)
            return candidate === "CurrentExact1!"
        },
        save: async () => { saved = true },
    }
    User.findById = () => ({ select: async () => user })
    const res = responseRecorder()

    await controller.updatePassword({
        user: { _id: "user-id" },
        body: { oldPassword: "CurrentExact1!", newPassword: "NewExact2!" },
    }, res)

    assert.equal(res.statusCode, 200)
    assert.deepEqual(compared, ["CurrentExact1!"])
    assert.equal(user.password, "NewExact2!")
    assert.equal(saved, true)
})

test("Google-only account cannot use the normal password-change endpoint", async () => {
    let passwordChecked = false
    let saved = false
    const user = {
        googleSub: "verified-google-subject",
        matchPassword: async () => { passwordChecked = true; return true },
        save: async () => { saved = true },
    }
    User.findById = async () => user
    const res = responseRecorder()

    await controller.updatePassword({
        user: { _id: "google-user" },
        body: { oldPassword: "CurrentExact1!", newPassword: "NewExact2!" },
    }, res)

    assert.equal(res.statusCode, 403)
    assert.equal(res.body.code, "GOOGLE_ONLY_PASSWORD_CHANGE")
    assert.equal(res.body.message, "Google accounts do not have a separate application password. Please manage your password through your Google Account.")
    assert.equal(passwordChecked, false)
    assert.equal(saved, false)
})

test("Google-only account cannot request or use the existing password-reset endpoints", async (t) => {
    const googleUser = {
        email: "person@gmail.com",
        googleSub: "verified-google-subject",
        getResetPasswordToken: () => { throw new Error("Google account must not create a password token") },
        save: async () => { throw new Error("Google account must not be modified") },
    }
    User.findOne = () => ({ select: async () => googleUser })

    await t.test("forgot password", async () => {
        const res = responseRecorder()
        await controller.forgotPassword({ body: { email: "Person@gmail.com" } }, res)
        assert.equal(res.statusCode, 403)
        assert.equal(res.body.code, "GOOGLE_ONLY_PASSWORD_CHANGE")
        assert.equal(res.body.message, "Google accounts do not have a separate application password. Please manage your password through your Google Account.")
    })

    await t.test("reset password", async () => {
        User.findOne = () => ({ select: async () => googleUser })
        const res = responseRecorder()
        await controller.resetPassword({
            body: { newPassword: "NewExact2!" },
            params: { token: "opaque-reset-token" },
        }, res)
        assert.equal(res.statusCode, 403)
        assert.equal(res.body.code, "GOOGLE_ONLY_PASSWORD_CHANGE")
        assert.equal(res.body.message, "Google accounts do not have a separate application password. Please manage your password through your Google Account.")
    })
})

test("password change rejects incorrect current password and does not save", async () => {
    let saved = false
    const user = {
        password: "stored-password-hash",
        matchPassword: async () => false,
        save: async () => { saved = true },
    }
    User.findById = () => ({ select: async () => user })
    const res = responseRecorder()

    await controller.updatePassword({
        user: { _id: "user-id" },
        body: { oldPassword: "Incorrect1!", newPassword: "NewExact2!" },
    }, res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, undefined)
    assert.equal(res.body.message, "Incorrect old password")
    assert.equal(saved, false)
})

test("password reset rejects a weak password before looking up the reset token", async () => {
    let queried = false
    User.findOne = async () => { queried = true }
    const res = responseRecorder()

    await controller.resetPassword({ body: { newPassword: "weak" }, params: { token: "token" } }, res)

    assert.equal(res.statusCode, 400)
    assert.equal(res.body.code, "VALIDATION_ERROR")
    assert.equal(queried, false)
})
