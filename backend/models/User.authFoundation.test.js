const test = require("node:test")
const assert = require("node:assert/strict")
const mongoose = require("mongoose")
const bcrypt = require("bcrypt")
const User = require("./User")

const originalHash = bcrypt.hash
const originalCompare = bcrypt.compare

const baseUser = {
    name: "Example Person",
    email: "Person@example.test",
    emailNormalized: "person@example.test",
}

const passwordSaveHook = () => User.schema.s.hooks._pres.get("save")
    .find((hook) => hook.fn.toString().includes("bcrypt.hash"))
    .fn

test.afterEach(() => {
    bcrypt.hash = originalHash
    bcrypt.compare = originalCompare
})

test("validates a local account with a password and no Google identity", async () => {
    const user = new User({ ...baseUser, password: "LocalPass1!" })

    await user.validate()

    assert.equal(user.googleSub, undefined)
})

test("validates a Google-only account without a password", async () => {
    const user = new User({ ...baseUser, googleSub: "verified-google-sub" })

    await user.validate()

    assert.equal(user.password, undefined)
})

test("validates a hybrid account with both credentials", async () => {
    const user = new User({
        ...baseUser,
        password: "LocalPass1!",
        googleSub: "verified-google-sub",
    })

    await user.validate()
})

test("rejects a new account with neither credential", async () => {
    const user = new User(baseUser)

    await assert.rejects(user.validate(), (error) => Boolean(error.errors.password))
})

test("rejects an empty Google identifier rather than treating it as missing", async () => {
    const user = new User({ ...baseUser, password: "LocalPass1!", googleSub: "" })

    await assert.rejects(user.validate(), (error) => Boolean(error.errors.googleSub))
})

test("hashes a supplied modified password with bcrypt cost 10", async () => {
    const calls = []
    bcrypt.hash = async (password, cost) => {
        calls.push({ password, cost })
        return "mock-bcrypt-hash"
    }
    const user = new User({ ...baseUser, password: "LocalPass1!" })

    await passwordSaveHook().call(user)

    assert.deepEqual(calls, [{ password: "LocalPass1!", cost: 10 }])
    assert.equal(user.password, "mock-bcrypt-hash")
})

test("does not hash an absent password or an empty password", async () => {
    let hashCalls = 0
    bcrypt.hash = async () => { hashCalls += 1; return "unexpected-hash" }
    const googleUser = new User({ ...baseUser, googleSub: "verified-google-sub" })
    const emptyPasswordUser = new User({ ...baseUser, googleSub: "verified-google-sub", password: "" })

    await passwordSaveHook().call(googleUser)
    await passwordSaveHook().call(emptyPasswordUser)

    assert.equal(hashCalls, 0)
    assert.equal(googleUser.password, undefined)
    assert.equal(emptyPasswordUser.password, "")
})

test("password comparison still uses bcrypt for a stored local hash", async () => {
    const calls = []
    bcrypt.compare = async (candidate, storedHash) => {
        calls.push({ candidate, storedHash })
        return candidate === "LocalPass1!" && storedHash === "stored-bcrypt-hash"
    }
    const user = new User({ ...baseUser, password: "stored-bcrypt-hash" })

    assert.equal(await user.matchPassword("LocalPass1!"), true)
    assert.deepEqual(calls, [{ candidate: "LocalPass1!", storedHash: "stored-bcrypt-hash" }])
})

test("Google-only password comparison safely returns false without calling bcrypt", async () => {
    let compareCalls = 0
    bcrypt.compare = async () => { compareCalls += 1; throw new Error("must not compare") }
    const user = new User({ ...baseUser, googleSub: "verified-google-sub" })

    assert.equal(await user.matchPassword("LocalPass1!"), false)
    assert.equal(compareCalls, 0)
})

test("password and Google subject remain excluded from normal queries", () => {
    assert.equal(User.schema.path("password").options.select, false)
    assert.equal(User.schema.path("googleSub").options.select, false)
})

test("existing user updates without a selected password do not hash or require it", async () => {
    let hashCalls = 0
    bcrypt.hash = async () => { hashCalls += 1; return "unexpected-hash" }
    const user = User.hydrate({
        _id: new mongoose.Types.ObjectId(),
        name: "Example Person",
        email: "Person@example.test",
        emailNormalized: "person@example.test",
    })
    user.name = "Changed Person"

    assert.equal(user.isNew, false)
    assert.equal(user.password, undefined)
    assert.equal(user.isModified("password"), false)
    await user.validate()
    await passwordSaveHook().call(user)

    assert.equal(hashCalls, 0)
})

test("Google subject has no automatic schema index declaration", () => {
    const schemaIndexes = User.schema.indexes()

    assert.equal(schemaIndexes.some(([keys]) => Object.prototype.hasOwnProperty.call(keys, "googleSub")), false)
    assert.equal(schemaIndexes.some(([keys]) => Object.prototype.hasOwnProperty.call(keys, "emailNormalized")), false)
    assert.equal(schemaIndexes.some(([keys, options]) => keys.email === 1 && options.unique === true), true)
})
