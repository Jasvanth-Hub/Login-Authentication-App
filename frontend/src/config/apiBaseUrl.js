const API_PATH = "/api/v1/user"
const DEVELOPMENT_API_URL = `http://localhost:4000${API_PATH}`

const isLoopbackHost = (hostname) => {
    const host = hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "")

    if (
        host === "localhost" ||
        host.endsWith(".localhost") ||
        host === "localhost.localdomain" ||
        host === "ip6-localhost" ||
        host === "ip6-loopback" ||
        host === "::1"
    ) {
        return true
    }

    const octets = host.split(".")
    if (octets.length === 4 && octets.every((octet) => /^\d+$/.test(octet))) {
        return Number(octets[0]) === 127 && octets.slice(1).every((octet) => Number(octet) <= 255)
    }

    // IPv4-mapped IPv6 loopback addresses are also local addresses.
    if (/^::ffff:7f[0-9a-f]{2}:/i.test(host)) {
        return true
    }

    return false
}

const normalizeApiBaseUrl = (value, { production = false } = {}) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new Error("REACT_APP_API_BASE_URL is required for production builds.")
    }

    const input = value.trim()
    if (!/^https?:\/\//i.test(input)) {
        throw new Error("REACT_APP_API_BASE_URL must be an absolute HTTP or HTTPS URL.")
    }

    let url
    try {
        url = new URL(input)
    } catch {
        throw new Error("REACT_APP_API_BASE_URL must be a valid absolute URL.")
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error("REACT_APP_API_BASE_URL must use HTTP or HTTPS.")
    }

    if (url.username || url.password) {
        throw new Error("REACT_APP_API_BASE_URL must not contain URL credentials.")
    }

    const normalizedPath = url.pathname.replace(/\/+$/, "")
    if (normalizedPath !== API_PATH || url.search || url.hash) {
        throw new Error(`REACT_APP_API_BASE_URL path must be exactly ${API_PATH}.`)
    }

    if (production && url.protocol !== "https:") {
        throw new Error("Production REACT_APP_API_BASE_URL must use HTTPS.")
    }

    if (production && isLoopbackHost(url.hostname)) {
        throw new Error("Production REACT_APP_API_BASE_URL must not use a loopback host.")
    }

    return `${url.origin}${API_PATH}`
}

const resolveApiBaseUrl = (value, production = false) => {
    if (!production && (typeof value !== "string" || !value.trim())) {
        return DEVELOPMENT_API_URL
    }

    return normalizeApiBaseUrl(value, { production })
}

module.exports = { normalizeApiBaseUrl, resolveApiBaseUrl }
