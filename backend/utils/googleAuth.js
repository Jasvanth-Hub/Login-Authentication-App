const { OAuth2Client } = require("google-auth-library")
const { validateEmail } = require("./userValidation")

const GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"])
const MAX_ID_TOKEN_LENGTH = 16_384
const googleClient = new OAuth2Client()

class GoogleAuthError extends Error {
    constructor(code, statusCode, message) {
        super(message)
        this.name = "GoogleAuthError"
        this.code = code
        this.statusCode = statusCode
    }
}

const authenticationFailure = () => new GoogleAuthError(
    "GOOGLE_AUTH_FAILED",
    401,
    "Google authentication could not be verified.",
)

const verifyGoogleIdToken = async (
    idToken,
    { clientId = process.env.GOOGLE_CLIENT_ID, client = googleClient, now = Date.now() } = {},
) => {
    if (typeof clientId !== "string" || clientId.trim().length === 0) {
        throw new GoogleAuthError(
            "GOOGLE_AUTH_NOT_CONFIGURED",
            503,
            "Google authentication is not configured.",
        )
    }

    if (typeof idToken !== "string" || idToken.length === 0 || idToken.length > MAX_ID_TOKEN_LENGTH) {
        throw authenticationFailure()
    }

    let payload
    try {
        const ticket = await client.verifyIdToken({ idToken, audience: clientId })
        payload = ticket && typeof ticket.getPayload === "function" ? ticket.getPayload() : null
    } catch (_) {
        // Do not relay JWT library or token contents to clients or logs.
        throw authenticationFailure()
    }

    if (!payload || payload.aud !== clientId || !GOOGLE_ISSUERS.has(payload.iss)) {
        throw authenticationFailure()
    }
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp * 1000 <= now) {
        throw authenticationFailure()
    }
    if (typeof payload.sub !== "string" || !/^[\x21-\x7E]{1,255}$/.test(payload.sub)) {
        throw authenticationFailure()
    }
    if (payload.email_verified !== true || validateEmail(payload.email)) {
        throw authenticationFailure()
    }

    return {
        sub: payload.sub,
        email: payload.email,
        name: typeof payload.name === "string" ? payload.name : undefined,
        hostedDomain: typeof payload.hd === "string" ? payload.hd : undefined,
    }
}

const isGoogleEmailAuthoritative = ({ email, hostedDomain }) => {
    if (typeof email !== "string") return false

    const emailDomain = email.slice(email.lastIndexOf("@") + 1).toLowerCase()
    if (emailDomain === "gmail.com") return true

    // Google documents a verified `hd` claim as the Workspace ownership signal;
    // do not infer Workspace ownership from the email's domain suffix.
    return typeof hostedDomain === "string" && hostedDomain.length > 0 && hostedDomain.trim() === hostedDomain
}

module.exports = {
    GoogleAuthError,
    isGoogleEmailAuthoritative,
    verifyGoogleIdToken,
}
