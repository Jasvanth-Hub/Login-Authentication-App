const normalizeEmail = (email) => {
    if (typeof email !== "string") {
        throw new TypeError("Email must be a string.")
    }

    return email.toLowerCase()
}

const selectIfSupported = (query, projection) => (
    query && typeof query.select === "function" ? query.select(projection) : query
)

const findEmailConflict = async (User, emailNormalized, excludeUserId, authProjection = null) => {
    const excludeCurrentUser = excludeUserId === undefined || excludeUserId === null
        ? {}
        : { _id: { $ne: excludeUserId } }
    const normalizedQuery = User.findOne({
        emailNormalized,
        ...excludeCurrentUser,
    })
    const normalizedConflict = await selectIfSupported(
        normalizedQuery,
        authProjection || "email",
    )

    if (normalizedConflict) {
        return normalizedConflict
    }

    // Existing records have no normalized field until the explicit migration runs.
    // Compare those legacy values in JavaScript to use the same Unicode lowercase
    // behavior as normalizeEmail, without altering their stored/display email.
    const legacyQuery = User.find({
        ...excludeCurrentUser,
        $or: [
            { emailNormalized: { $exists: false } },
            { emailNormalized: null },
        ],
    })
    const legacyProjection = authProjection ? `email ${authProjection}` : "email"
    const legacyUsers = await selectIfSupported(legacyQuery, legacyProjection)

    return legacyUsers.find((user) => (
        typeof user.email === "string" && normalizeEmail(user.email) === emailNormalized
    )) || null
}

module.exports = { normalizeEmail, findEmailConflict }
