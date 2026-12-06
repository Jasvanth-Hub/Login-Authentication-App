const app = require("./app")
const { connectDatabase } = require("./config/database")
const cloudinary = require("cloudinary")


const startServer = async () => {
    try {
        await connectDatabase()

        cloudinary.config({
            cloud_name: process.env.CLOUDINARY_NAME,
            api_key: process.env.CLOUDINARY_API_KEY,
            api_secret: process.env.CLOUDINARY_API_SECRET
        })

        const port = Number(process.env.PORT) || 4000

        app.listen(port, "0.0.0.0", () => {
            console.log(`The server is running at port : ${port}`)
        })
    } catch {
        console.error("Database connection failed. HTTP server was not started.")
        process.exit(1)
    }
}

startServer()



