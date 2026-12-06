
const nodemailer = require("nodemailer")

exports.sendEmail = async (options) =>{
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env
    const missingSettings = [
        ["SMTP_HOST", SMTP_HOST],
        ["SMTP_PORT", SMTP_PORT],
        ["SMTP_USER", SMTP_USER],
        ["SMTP_PASSWORD", SMTP_PASSWORD],
        ["SMTP_FROM", SMTP_FROM]
    ].filter(([, value]) => !value).map(([name]) => name)

    if (missingSettings.length) {
        throw new Error(`Missing email configuration: ${missingSettings.join(", ")}`)
    }

    const port = Number(SMTP_PORT)
    if (!Number.isInteger(port) || port <= 0) {
        throw new Error("SMTP_PORT must be a valid port number")
    }

    const transport = nodemailer.createTransport({
        host: SMTP_HOST,
        port,
        secure: port === 465,
        auth: {
          user: SMTP_USER,
          pass: SMTP_PASSWORD
        }
      })

    const mailOptions ={
        from: SMTP_FROM,
        to:options.email,
        subject:options.subject,
        text:options.message
    }

    await transport.sendMail(mailOptions)

}
