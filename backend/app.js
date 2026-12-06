const express = require("express")
const path = require("path")
const cors = require("cors");
const cookieParser = require("cookie-parser")
const { isAllowedFrontendOrigin } = require("./utils/frontendOrigin")

const app = express()

if (process.env.NODE_ENV !== "production") {
    require("dotenv").config({ path: path.resolve(__dirname, "config", "config.env") })
}

app.use(cors({
    origin: (origin, callback) => {
        // Keep non-browser clients working on existing endpoints. The Google
        // endpoint applies its own mandatory Origin and custom-header checks.
        if (!origin || isAllowedFrontendOrigin(origin)) {
            return callback(null, true)
        }

        return callback(null, false)
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true, // Allow cookies to be sent
    allowedHeaders: ["Content-Type", "Authorization", "x-csrf-token", "x-auth-request"],
    exposedHeaders: ["set-cookie"] // Expose the set-cookie header
}));

app.use(express.json({limit: "50mb"}))
app.use(express.urlencoded({limit:"50mb",  extended:true}))
app.use(cookieParser())

app.timeout = 3000000;

app.get("/", (req, res) => {
    res.status(200).json({
        status: true,
        message: "It's working .."
    })
})

const user = require("./routes/user")

app.use("/api/v1/user",user)

// app.use(express.static(path.join(__dirname,"../frontend/build")))

// app.get("*",(req,res)=>{
//     res.sendFile(path.resolve(__dirname,"../frontend/build/index.html"))
// })

module.exports = app
