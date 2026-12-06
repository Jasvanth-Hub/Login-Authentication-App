const { sendEmail } = require("../Middlewares/sendEmail")
const User = require("../models/User")
const crypto = require("crypto")
const cloudinary = require("cloudinary")
const { validateName, validateEmail, validatePassword, validateCurrentPassword } = require("../utils/userValidation")
const { normalizeEmail, findEmailConflict } = require("../utils/emailNormalization")
const { setAuthCookie, clearAuthCookie } = require("../utils/authCookie")
const googleAuth = require("../utils/googleAuth")
const { isAllowedFrontendOrigin } = require("../utils/frontendOrigin")

const sendValidationError = (res, message) => res.status(400).json({
    success: false,
    code: "VALIDATION_ERROR",
    message,
})

const sendDuplicateEmailError = (res) => res.status(409).json({
    success: false,
    code: "EMAIL_ALREADY_EXISTS",
    message: "An account with this email already exists.",
})

const AUTH_CREDENTIAL_PROJECTION = "+password +googleSub"
const AUTH_STATE_CONFLICT_MESSAGE = "This account's sign-in configuration needs support. Please contact support."
const GOOGLE_ONLY_PASSWORD_MESSAGE = "This email is registered with Google. Please sign in with Google."
const PASSWORD_ACCOUNT_GOOGLE_MESSAGE = "This email is already registered with a password. Please sign in with your email and password."
const GOOGLE_ONLY_PASSWORD_CHANGE_MESSAGE = "Google accounts do not have a separate application password. Please manage your password through your Google Account."

const getAccountAuthProvider = (user) => {
    const hasPasswordField = user.password !== undefined && user.password !== null
    const hasPassword = typeof user.password === "string" && user.password.length > 0
    const hasGoogleSubField = user.googleSub !== undefined && user.googleSub !== null
    const hasValidGoogleSub = typeof user.googleSub === "string" && user.googleSub.length > 0

    if (hasPasswordField && !hasPassword) return "conflict"
    if (hasPassword && hasGoogleSubField) return "conflict"
    if (hasPassword) return "password"
    if (hasValidGoogleSub && !hasPasswordField) return "google"
    return "conflict"
}

const sendAuthStateConflict = (res) => res.status(409).json({
    success: false,
    code: "ACCOUNT_AUTH_STATE_CONFLICT",
    message: AUTH_STATE_CONFLICT_MESSAGE,
})

const sendGoogleOnlyPasswordChangeError = (res) => res.status(403).json({
    success: false,
    code: "GOOGLE_ONLY_PASSWORD_CHANGE",
    message: GOOGLE_ONLY_PASSWORD_CHANGE_MESSAGE,
})

const withAuthCredentials = (query) => (
    query && typeof query.select === "function"
        ? query.select(AUTH_CREDENTIAL_PROJECTION)
        : query
)

const findUserByIdWithAuthCredentials = (id) => withAuthCredentials(User.findById(id))

const isEmailDuplicateError = (err) => err && err.code === 11000 && (
    !err.keyPattern || err.keyPattern.email || err.keyPattern.emailNormalized ||
    err.keyValue && (Object.prototype.hasOwnProperty.call(err.keyValue, "email") ||
        Object.prototype.hasOwnProperty.call(err.keyValue, "emailNormalized"))
)

const toPublicUser = (user) => ({
    name: user.name,
    email: user.email,
    avatar: user.avatar ? { url: user.avatar.url } : null,
    authProvider: getAccountAuthProvider(user),
})

exports.register = async (req, res) => {
    try {

        const { name, email, password, avatar } = req.body
        const validationMessage = validateName(name) || validateEmail(email) || validatePassword(password)
        if (validationMessage) {
            return sendValidationError(res, validationMessage)
        }

        const existingUser = await findEmailConflict(
            User,
            normalizeEmail(email),
            undefined,
            AUTH_CREDENTIAL_PROJECTION,
        )

        if(existingUser)
        {
            const authProvider = getAccountAuthProvider(existingUser)
            if (authProvider === "google") {
                return res.status(409).json({
                    success: false,
                    code: "GOOGLE_ONLY_ACCOUNT",
                    message: GOOGLE_ONLY_PASSWORD_MESSAGE,
                })
            }
            if (authProvider === "conflict") return sendAuthStateConflict(res)
            return sendDuplicateEmailError(res)
        }

        const myCloud = await cloudinary.v2.uploader.upload(avatar, {
            folder: "avatars"
        })

        const user = await User.create({
            name, email, emailNormalized: normalizeEmail(email), password, avatar: {
                public_id: myCloud.public_id,
                url: myCloud.secure_url
            }
        })

        const token = await user.generateToken()

        setAuthCookie(res, token)
        res.status(200).json({
            success: true,
            user: toPublicUser(user),
            message: "loggined successfully.."
        })


    } catch (err) {
        if (isEmailDuplicateError(err)) {
            try {
                const racedUser = await findEmailConflict(
                    User,
                    normalizeEmail(req.body && req.body.email),
                    undefined,
                    AUTH_CREDENTIAL_PROJECTION,
                )
                if (racedUser) {
                    const authProvider = getAccountAuthProvider(racedUser)
                    if (authProvider === "google") {
                        return res.status(409).json({
                            success: false,
                            code: "GOOGLE_ONLY_ACCOUNT",
                            message: GOOGLE_ONLY_PASSWORD_MESSAGE,
                        })
                    }
                    if (authProvider === "conflict") return sendAuthStateConflict(res)
                }
            } catch (_) {
                // Preserve the safe duplicate response if the follow-up check fails.
            }
            return sendDuplicateEmailError(res)
        }
        res.status(500).json({
            success: false,
            message: "Registration could not be completed. Please try again."
        })
        return;
    }
}


exports.login = async (req, res) => {
    try {

        const { email, password } = req.body
        const emailValidationMessage = validateEmail(email)
        if (emailValidationMessage) {
            return sendValidationError(res, emailValidationMessage)
        }

        // Classify the account before checking password policy or comparing a
        // password so Google-only accounts always receive the correct guidance.
        const user = await findEmailConflict(
            User,
            normalizeEmail(email),
            undefined,
            AUTH_CREDENTIAL_PROJECTION,
        )
        if (!user) {
            return res.status(400).json({
                success: false,
                message: "User does not exist."
            })
        }

        const authProvider = getAccountAuthProvider(user)
        if (authProvider === "google") {
            return res.status(409).json({
                success: false,
                code: "GOOGLE_ONLY_ACCOUNT",
                message: GOOGLE_ONLY_PASSWORD_MESSAGE,
            })
        }
        if (authProvider !== "password") return sendAuthStateConflict(res)

        const passwordValidationMessage = validatePassword(password)
        if (passwordValidationMessage) {
            return sendValidationError(res, passwordValidationMessage)
        }

        const isMatch = await user.matchPassword(password)

        if (!isMatch) {
            return res.status(400).json({
                success: false,
                message: "Incorrect password"
            })
        }

        const token = await user.generateToken()

        setAuthCookie(res, token)
        res.status(200).json({
            success: true,
            user: toPublicUser(user),
            message: "loggined successfully.."
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Login could not be completed. Please try again."
        })
        return;
    }
}

const issueGoogleSession = async (res, user) => {
    const token = await user.generateToken()
    setAuthCookie(res, token)
    return res.status(200).json({
        success: true,
        user: toPublicUser(user),
        message: "Signed in with Google successfully.",
    })
}

const findGoogleUser = async (googleSub) => User.findOne({ googleSub }).select(AUTH_CREDENTIAL_PROJECTION)

exports.googleAuth = async (req, res) => {
    if (!isAllowedFrontendOrigin(req.get("origin")) || req.get("x-auth-request") !== "google-sign-in") {
        return res.status(403).json({
            success: false,
            code: "GOOGLE_AUTH_FAILED",
            message: "Google authentication request was rejected.",
        })
    }

    let verifiedSub
    try {
        const claims = await googleAuth.verifyGoogleIdToken(req.body && req.body.credential)
        verifiedSub = claims.sub

        const linkedUser = await findGoogleUser(claims.sub)
        if (linkedUser) {
            if (getAccountAuthProvider(linkedUser) === "google") {
                return issueGoogleSession(res, linkedUser)
            }
            return sendAuthStateConflict(res)
        }

        if (!googleAuth.isGoogleEmailAuthoritative(claims)) {
            return res.status(403).json({
                success: false,
                code: "GOOGLE_EMAIL_VERIFICATION_REQUIRED",
                message: "Additional email verification is required before using this account.",
            })
        }

        const existingEmailUser = await findEmailConflict(
            User,
            normalizeEmail(claims.email),
            undefined,
            AUTH_CREDENTIAL_PROJECTION,
        )
        if (existingEmailUser) {
            const authProvider = getAccountAuthProvider(existingEmailUser)
            if (authProvider === "password") {
                return res.status(409).json({
                    success: false,
                    code: "PASSWORD_ACCOUNT_GOOGLE_AUTH",
                    message: PASSWORD_ACCOUNT_GOOGLE_MESSAGE,
                })
            }
            if (authProvider === "conflict") return sendAuthStateConflict(res)
            return res.status(409).json({
                success: false,
                code: "GOOGLE_ACCOUNT_MISMATCH",
                message: "This email is already registered with a different Google account.",
            })
        }

        const nameError = validateName(claims.name)
        if (nameError) return sendValidationError(res, nameError)

        const user = await User.create({
            name: claims.name,
            email: claims.email,
            emailNormalized: normalizeEmail(claims.email),
            googleSub: claims.sub,
        })
        return issueGoogleSession(res, user)
    } catch (err) {
        if (err instanceof googleAuth.GoogleAuthError) {
            return res.status(err.statusCode).json({
                success: false,
                code: err.code,
                message: err.message,
            })
        }

        if (err && err.code === 11000) {
            try {
                if (verifiedSub) {
                    const racedGoogleUser = await findGoogleUser(verifiedSub)
                    if (racedGoogleUser) {
                        if (getAccountAuthProvider(racedGoogleUser) === "google") {
                            return issueGoogleSession(res, racedGoogleUser)
                        }
                        return sendAuthStateConflict(res)
                    }
                }

                const racedEmailUser = await findEmailConflict(
                    User,
                    normalizeEmail(claims.email),
                    undefined,
                    AUTH_CREDENTIAL_PROJECTION,
                )
                if (racedEmailUser) {
                    const authProvider = getAccountAuthProvider(racedEmailUser)
                    if (authProvider === "password") {
                        return res.status(409).json({
                            success: false,
                            code: "PASSWORD_ACCOUNT_GOOGLE_AUTH",
                            message: PASSWORD_ACCOUNT_GOOGLE_MESSAGE,
                        })
                    }
                    if (authProvider === "conflict") return sendAuthStateConflict(res)
                    return res.status(409).json({
                        success: false,
                        code: "GOOGLE_ACCOUNT_MISMATCH",
                        message: "This email is already registered with a different Google account.",
                    })
                }
            } catch (_) {
                // Keep database and identity details out of the response.
            }
            return res.status(409).json({
                success: false,
                code: "ACCOUNT_CONFLICT",
                message: "An account with this email already exists. Sign in using its existing method.",
            })
        }

        return res.status(500).json({
            success: false,
            code: "GOOGLE_AUTH_FAILED",
            message: "Google authentication could not be completed. Please try again.",
        })
    }
}

exports.logOut = async (req, res) => {
    try {

        const user = await findUserByIdWithAuthCredentials(req.user._id)

        clearAuthCookie(res)
        res.status(200).json({
            success: true,
            user: user ? toPublicUser(user) : null,
            message: "Logged Out.."
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message

        })
        return;
    }
}

exports.updatePassword = async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body
        const currentPasswordError = validateCurrentPassword(oldPassword)
        if (currentPasswordError) {
            return sendValidationError(res, currentPasswordError)
        }
        const newPasswordError = validatePassword(newPassword)
        if (newPasswordError) {
            return sendValidationError(res, newPasswordError)
        }

        const user = await findUserByIdWithAuthCredentials(req.user._id)
        if (!user) {
            return res.status(401).json({ success: false, message: "Authentication is required." })
        }

        const authProvider = getAccountAuthProvider(user)
        if (authProvider === "google") {
            return sendGoogleOnlyPasswordChangeError(res)
        }
        if (authProvider !== "password") return sendAuthStateConflict(res)

        const isMatch = await user.matchPassword(oldPassword)

        if (!isMatch) {
            return res.status(400).json({
                success: false,
                message: "Incorrect old password"
            })
        }

        user.password = newPassword
        await user.save()

        res.status(200).json({
            success: true,
            message: "Password Updated.."
        })


    } catch (err) {
        res.status(501).json({
            success: false,
            message: "Password update could not be completed. Please try again."
        })
        return;
    }
}


exports.updateProfile = async (req, res) => {
    try {
        const { name, email, avatar } = req.body

        if (name !== undefined) {
            const nameError = validateName(name)
            if (nameError) return sendValidationError(res, nameError)
        }
        if (email !== undefined) {
            const emailError = validateEmail(email)
            if (emailError) return sendValidationError(res, emailError)
        }

        const user = await findUserByIdWithAuthCredentials(req.user._id)
        if (!user) {
            return res.status(401).json({ success: false, message: "Authentication is required." })
        }

        const authProvider = getAccountAuthProvider(user)
        if (authProvider === "conflict") return sendAuthStateConflict(res)
        if (authProvider === "google" && email !== undefined && normalizeEmail(email) !== normalizeEmail(user.email)) {
            return res.status(403).json({
                success: false,
                code: "GOOGLE_ONLY_EMAIL_CHANGE",
                message: "Google accounts cannot change their application email here. Please manage your email through your Google Account.",
            })
        }

        if (email !== undefined && authProvider === "password") {
            const emailNormalized = normalizeEmail(email)
            const existingUser = await findEmailConflict(User, emailNormalized, user._id)
            if (existingUser) {
                return sendDuplicateEmailError(res)
            }
            user.email = email
            user.emailNormalized = emailNormalized
        }

        if (name !== undefined) {
            user.name = name
        }
        if (avatar) {
            const existingAvatarPublicId = user.avatar && user.avatar.public_id
            if (existingAvatarPublicId) {
                await cloudinary.v2.uploader.destroy(existingAvatarPublicId)
            }

            const myCloud = await cloudinary.v2.uploader.upload(avatar, {
                folder: "avatars"
            })

            user.avatar = {
                public_id: myCloud.public_id,
                url: myCloud.secure_url,
            }

        }

        await user.save()

        res.status(200).json({
            success: true,
            user: toPublicUser(user),
            message: "Profile Updated successfully .."
        })

    } catch (err) {
        if (isEmailDuplicateError(err)) {
            return sendDuplicateEmailError(res)
        }
        res.status(500).json({
            success: false,
            message: "Profile update could not be completed. Please try again."
        })
        return;
    }
}

exports.deleteAccount = async (req, res) => {
    try {

        const user = await findUserByIdWithAuthCredentials(req.user._id);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        if (user.avatar && user.avatar.public_id) {
            await cloudinary.v2.uploader.destroy(user.avatar.public_id)
        }

        await User.deleteOne({ _id: req.user._id })

        clearAuthCookie(res)

        res.status(200).json({
            success: true,
            user: toPublicUser(user),
            message: "Account deleted successfully.."
        })


    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        })
        return;
    }
}

exports.myProfile = async (req, res) => {
    try {

        const user = await findUserByIdWithAuthCredentials(req.user._id)

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Please Login ."
            })
        }

        res.status(200).json({
            success: true,
            user: toPublicUser(user),
            message: "User loaded successfully .."
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        })
        return;
    }
}

exports.forgotPassword = async (req, res) => {
    try {

        const { email } = req.body

        const user = await findEmailConflict(
            User,
            normalizeEmail(email),
            undefined,
            AUTH_CREDENTIAL_PROJECTION,
        )

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found .."
            })
        }

        const authProvider = getAccountAuthProvider(user)
        if (authProvider === "google") return sendGoogleOnlyPasswordChangeError(res)
        if (authProvider !== "password") return sendAuthStateConflict(res)

        const resetPasswordToken = user.getResetPasswordToken()

        await user.save()


        const resetUrl = `${req.protocol}://${req.get("host")}/api/v1/user/resetpassword/${resetPasswordToken}`

        const message = `Reset your password by clicking on the link below: \n\n ${resetUrl}`

        try {

            await sendEmail({ email: user.email, subject: "Reset Password", message })

            res.status(200).json({
                success: true,
                message: `Email sent successfully to .. ${user.email}`
            })

        } catch (err) {
            user.resetPasswordToken = undefined
            user.resetPasswordExpire = undefined

            await user.save()

            res.status(500).json({
                success: false,
                message: err.message
            })
            return;
        }

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        })

        return;
    }
}




exports.resetPassword = async (req, res) => {
    try {

        const { newPassword } = req.body
        const passwordError = validatePassword(newPassword)
        if (passwordError) {
            return sendValidationError(res, passwordError)
        }


        const resetPasswordToken = crypto.createHash("sha256").update(req.params.token).digest("hex")

        const user = await User.findOne({ resetPasswordToken, resetPasswordExpire: { $gt: Date.now() } })
            .select(AUTH_CREDENTIAL_PROJECTION)


        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Token expired or Invalid token .."
            })
        }

        const authProvider = getAccountAuthProvider(user)
        if (authProvider === "google") return sendGoogleOnlyPasswordChangeError(res)
        if (authProvider !== "password") return sendAuthStateConflict(res)

        user.password = newPassword

        user.resetPasswordToken = undefined
        user.resetPasswordExpire = undefined

        await user.save()

        res.status(201).json({
            success: true,
            user: user.name,
            message: "Your password has been reset successfully, proceed your login .."
        })

    } catch (err) {
        res.status(500).json({
            success: false,
            message: "Password reset could not be completed. Please try again."
        })
        return;
    }
}
