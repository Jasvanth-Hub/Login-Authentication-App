const NAME_PATTERN = /^\p{L}[\p{L}\p{M}]*(?:[ '\u2019-][\p{L}\p{M}]+)*$/u;
const EMAIL_LOCAL_PATTERN = /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~.-]+$/u;
const DOMAIN_LABEL_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u;
const UPPERCASE_PATTERN = /\p{Lu}/u;
const LOWERCASE_PATTERN = /\p{Ll}/u;
const NUMBER_PATTERN = /\p{N}/u;
const SYMBOL_PATTERN = /[\p{P}\p{S}]/u;
const WHITESPACE_PATTERN = /\s/u;

const validateName = (name) => {
    if (typeof name !== "string" || name.length === 0 || name.trim().length === 0) {
        return "Name is required.";
    }
    if (name !== name.trim()) {
        return "Name cannot start or end with whitespace.";
    }
    if (!NAME_PATTERN.test(name)) {
        return "Name may contain Unicode letters, spaces, apostrophes, and hyphens only.";
    }
    return null;
};

const validateEmail = (email) => {
    if (typeof email !== "string" || email.length === 0) {
        return "Email is required.";
    }
    if (WHITESPACE_PATTERN.test(email)) {
        return "Email cannot contain whitespace.";
    }
    const parts = email.split("@")
    const localPart = parts[0]
    const domainLabels = (parts[1] || "").split(".")
    const validLocalPart = EMAIL_LOCAL_PATTERN.test(localPart)
        && !localPart.startsWith(".")
        && !localPart.endsWith(".")
        && !localPart.includes("..")
    const validDomain = domainLabels.length > 1
        && domainLabels.every((label) => DOMAIN_LABEL_PATTERN.test(label))
    if (parts.length !== 2 || !validLocalPart || !validDomain) {
        return "Enter a valid email address.";
    }
    return null;
};

const validatePassword = (password) => {
    if (typeof password !== "string" || password.length === 0) {
        return "Password is required.";
    }
    if (WHITESPACE_PATTERN.test(password)) {
        return "Password cannot contain whitespace.";
    }
    if (Array.from(password).length < 8) {
        return "Password must be at least 8 characters long.";
    }
    if (!UPPERCASE_PATTERN.test(password)) {
        return "Password must include at least one uppercase letter.";
    }
    if (!LOWERCASE_PATTERN.test(password)) {
        return "Password must include at least one lowercase letter.";
    }
    if (!NUMBER_PATTERN.test(password)) {
        return "Password must include at least one number.";
    }
    if (!SYMBOL_PATTERN.test(password)) {
        return "Password must include at least one symbol.";
    }
    return null;
};

const validateCurrentPassword = (password) => (
    typeof password === "string" && password.length > 0
        ? null
        : "Current password is required."
);

module.exports = {
    validateName,
    validateEmail,
    validatePassword,
    validateCurrentPassword,
};
