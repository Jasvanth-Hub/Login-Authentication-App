const { normalizeApiBaseUrl } = require("../src/config/apiBaseUrl")

try {
    normalizeApiBaseUrl(process.env.REACT_APP_API_BASE_URL, { production: true })
} catch (error) {
    console.error(error.message)
    process.exitCode = 1
}
