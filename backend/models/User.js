const mongoose = require("mongoose")
const bcrypt = require("bcrypt")
const jwt  = require("jsonwebtoken")
const crypto = require("crypto")
const { AUTH_SESSION_LIFETIME_SECONDS } = require("../utils/authCookie")

const userSchema = new mongoose.Schema({
    name:{
        type:String,
        required:[true,"Please enter a name"],
    },
    avatar:{
        public_id:String,
        url:String
    },
    email:{
        type:String,
        required:[true,"Please enter an email"],
        unique:[true,"Email already exists"]
    },
    // Populated for new and edited accounts; legacy records are backfilled separately.
    // Deliberately has no schema index so normal Mongoose startup cannot create it early.
    emailNormalized:{
        type:String,
        select:false
    },
    // Set only after backend verification of Google's identity token.
    // Its unique index must be created by a separately approved migration.
    googleSub:{
        type:String,
        select:false,
        validate:{
            validator:(value) => value === undefined || (typeof value === "string" && value.length > 0),
            message:"Google identifier cannot be empty."
        }
    },
    password:{
        type:String,
        minlength:[8,"Password must be at least 8 characters"],
        select:false
    },
    resetPasswordToken:String,
    resetPasswordExpire:Date
})

userSchema.pre("validate", function () {
    if (this.isNew && !this.password && !this.googleSub) {
        this.invalidate("password", "An account must have at least one authentication credential.")
    }
})

userSchema.pre("save", async function () {
    if (this.isModified("password") && typeof this.password === "string" && this.password.length > 0) {
        this.password = await bcrypt.hash(this.password, 10)
    }
})

userSchema.methods.matchPassword = async function(password)
{
    if (typeof this.password !== "string" || this.password.length === 0 || typeof password !== "string") {
        return false
    }

    return await bcrypt.compare(password,this.password)
}

userSchema.methods.generateToken = function()
{
    return jwt.sign(
        { _id: this._id },
        process.env.JWT_SECRET,
        { expiresIn: AUTH_SESSION_LIFETIME_SECONDS },
    )
}

userSchema.methods.getResetPasswordToken = function()
{
    const resetToken = crypto.randomBytes(20).toString("hex")

    this.resetPasswordToken = crypto.createHash("sha256").update(resetToken).digest("hex")

    this.resetPasswordExpire = Date.now()+10*60*1000

    return resetToken
}

module.exports = mongoose.model("User",userSchema)

