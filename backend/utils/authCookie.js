const AUTH_COOKIE_NAME = "token"
const AUTH_COOKIE_PATH = "/api/v1/user"
const AUTH_SESSION_LIFETIME_SECONDS = 30 * 24 * 60 * 60
const AUTH_COOKIE_LIFETIME_MS = AUTH_SESSION_LIFETIME_SECONDS * 1000

const getAuthCookieOptions = (now = Date.now()) => ({
    maxAge: AUTH_COOKIE_LIFETIME_MS,
    expires: new Date(now + AUTH_COOKIE_LIFETIME_MS),
    httpOnly: true,
    sameSite: "None",
    secure: true,
    path: AUTH_COOKIE_PATH,
})

const setAuthCookie = (res, token) => res.cookie(
    AUTH_COOKIE_NAME,
    token,
    getAuthCookieOptions(),
)

const clearAuthCookie = (res) => {
    const clearOptions = (path) => ({
        expires: new Date(0),
        httpOnly: true,
        sameSite: "None",
        secure: true,
        path,
    })

    res.cookie(AUTH_COOKIE_NAME, null, clearOptions(AUTH_COOKIE_PATH))
    res.cookie(AUTH_COOKIE_NAME, null, clearOptions("/"))
    return res
}

module.exports = {
    AUTH_COOKIE_LIFETIME_MS,
    AUTH_COOKIE_NAME,
    AUTH_COOKIE_PATH,
    AUTH_SESSION_LIFETIME_SECONDS,
    clearAuthCookie,
    getAuthCookieOptions,
    setAuthCookie,
}
