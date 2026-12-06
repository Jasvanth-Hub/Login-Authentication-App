const User = require("../models/User")
const jwt = require("jsonwebtoken")
const { AUTH_SESSION_LIFETIME_SECONDS } = require("../utils/authCookie")

exports.isAuthenticated = async (req, res,next) => {
    const unauthorized = () => res.status(401).json({
        success: false,
        message: "Please login first."
    })

    try {
        const token = req.cookies && req.cookies.token
        
        if (!token) {
            return unauthorized()
        }

        let decoded
        try {
            const clockTimestamp = Math.floor(Date.now() / 1000)
            decoded = jwt.verify(token, process.env.JWT_SECRET, {
                maxAge: AUTH_SESSION_LIFETIME_SECONDS,
                clockTimestamp,
            })
            if (!decoded || typeof decoded !== "object" || Array.isArray(decoded) ||
                !Number.isSafeInteger(decoded.iat) || decoded.iat <= 0 || decoded.iat > clockTimestamp) {
                return unauthorized()
            }
        } catch (error) {
            if (error instanceof jwt.JsonWebTokenError) {
                return unauthorized()
            }
            throw error
        }

        req.user = await User.findById(decoded._id)
        if (!req.user) {
            return unauthorized()
        }

        return next()
    } catch (err) {
        res.status(500).json({
            success:false,
            message:"Authentication service unavailable."
        })
        return;
    }

}
