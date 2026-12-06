const LOCAL_FRONTEND_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

const isLoopbackOrigin = (origin) => {
    try {
        const hostname = new URL(origin).hostname.toLowerCase().replace(/^\[|\]$/g, "")
        return hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "::1" ||
            hostname === "0.0.0.0" || /^127(?:\.\d{1,3}){3}$/.test(hostname) || hostname.startsWith("::ffff:127.")
    } catch (_) {
        return false
    }
}

const isAllowedFrontendOrigin = (
    origin,
    { frontendOrigin = process.env.FRONTEND_ORIGIN, nodeEnv = process.env.NODE_ENV } = {},
) => {
    if (typeof origin !== "string" || origin.length === 0) return false
    if (nodeEnv === "production" && isLoopbackOrigin(origin)) return false
    if (typeof frontendOrigin === "string" && frontendOrigin.length > 0 && origin === frontendOrigin) {
        return true
    }

    return nodeEnv !== "production" && LOCAL_FRONTEND_ORIGIN_PATTERN.test(origin)
}

module.exports = { isAllowedFrontendOrigin, isLoopbackOrigin }
