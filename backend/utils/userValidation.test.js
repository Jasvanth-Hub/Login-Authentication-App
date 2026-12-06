const test = require("node:test")
const assert = require("node:assert/strict")
const {
    validateName,
    validateEmail,
    validatePassword,
    validateCurrentPassword,
} = require("./userValidation")

test("name validation accepts normal, Unicode, apostrophe, and hyphen names", () => {
    for (const name of ["Mary Jane", "Anne-Marie", "O'Connor", "O’Connor", "José", "Jose\u0301 Álvarez"]) {
        assert.equal(validateName(name), null)
    }
})

test("name validation rejects empty, whitespace, padded, digit, and symbol values", () => {
    for (const name of ["", "   "]) assert.equal(validateName(name), "Name is required.")
    assert.equal(validateName(" Mary"), "Name cannot start or end with whitespace.")
    assert.equal(validateName("Mary "), "Name cannot start or end with whitespace.")
    assert.notEqual(validateName("Mary Jane2"), null)
    assert.notEqual(validateName("Mary_Jane"), null)
})

test("email validation accepts conventional addresses and rejects whitespace or malformed input", () => {
    for (const email of ["person@example.com", "first.last+tag@sub.example.co", "User@Example.COM"]) {
        assert.equal(validateEmail(email), null)
    }
    for (const email of [" person@example.com", "person@example.com ", "person @example.com"]) {
        assert.equal(validateEmail(email), "Email cannot contain whitespace.")
    }
    assert.notEqual(validateEmail("person@example"), null)
    assert.notEqual(validateEmail("person@@example.com"), null)
    assert.notEqual(validateEmail("first..last@example.com"), null)
    assert.notEqual(validateEmail("person@-example.com"), null)
})

test("password validation enforces length, character groups, and no whitespace", () => {
    assert.equal(validatePassword("Abcdef1!"), null)
    assert.equal(validatePassword("Aa1!"), "Password must be at least 8 characters long.")
    assert.equal(validatePassword("abcdefg1!"), "Password must include at least one uppercase letter.")
    assert.equal(validatePassword("ABCDEFG1!"), "Password must include at least one lowercase letter.")
    assert.equal(validatePassword("Abcdefg!"), "Password must include at least one number.")
    assert.equal(validatePassword("Abcdefg1"), "Password must include at least one symbol.")
    assert.equal(validatePassword("Abc def1!"), "Password cannot contain whitespace.")
})

test("current-password validation only requires a nonempty exact value", () => {
    assert.equal(validateCurrentPassword(""), "Current password is required.")
    assert.equal(validateCurrentPassword("legacy-current-value"), null)
})
