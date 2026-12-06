# Login Authentication App

A full-stack authentication application built with the MERN stack. It supports email-and-password authentication, Google sign-in, secure session cookies, profile management, and user-uploaded avatar storage.

## Features

### Authentication
- Register and sign in with an email address and password.
- Sign in or register with Google using Google Identity Services.
- Keep Google-only accounts separate from email-and-password accounts. Accounts are not automatically linked just because they use the same email address.
- Treat Gmail addresses as normal password-based accounts when they were registered with an application password.
- Display account-specific guidance when a user tries to use the wrong authentication method.

### Session and security
- Hash application passwords with bcrypt.
- Issue signed JWT sessions using secure, HTTP-only cookies.
- Configure cookies for HTTPS deployments with `Secure` and `SameSite=None` attributes.
- Enforce a 30-day maximum session lifetime, including legacy tokens that do not contain an expiry claim.
- Validate user input on both the frontend and backend.
- Return public user fields rather than password hashes or internal Google identifiers.
- Apply exact-origin CORS checks for the configured production frontend.

### Profile management
- Update profile names.
- Upload and update profile avatars using Cloudinary.
- Allow password-based accounts to update their email address and application password.
- Prevent Google-only accounts from changing their application email or using the application's password-change flow. They manage their Google password through Google.

### User interface
- Responsive login, registration, account, profile-update, and password-change pages.
- Responsive Google sign-in and sign-up buttons with an `OR` separator.
- Shared success, warning, and error notifications.
- A temporary **Coming Soon** page for Forgot Password. The email recovery-code flow is not part of the current release and is planned for a later update.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React, React Router, Redux, Axios, Material UI |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | Google Identity Services, JWT, bcrypt |
| Image storage | Cloudinary |
| Email | Nodemailer (used by the existing email-related backend functionality) |
| Testing | Node.js built-in test runner, Jest, React Testing Library |

## Project structure

```text
Login-Authentication-App/
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── Middlewares/
│   ├── models/
│   ├── routes/
│   ├── scripts/
│   ├── utils/
│   ├── app.js
│   ├── server.js
│   └── package.json
└── frontend/
    ├── public/
    ├── scripts/
    ├── src/
    └── package.json
```

## Prerequisites

- Node.js and npm
- A MongoDB database (MongoDB Atlas or a local MongoDB instance)
- A Cloudinary account for avatar uploads
- A Google Cloud project and OAuth 2.0 Web application client for Google sign-in

SMTP configuration is needed only for backend functionality that sends email. The user-facing Forgot Password page currently displays a Coming Soon message.

## Clone the repository

```bash
git clone https://github.com/Jasvanth-Hub/Login-Authentication-App.git
cd Login-Authentication-App
```

## Local development setup

Install dependencies separately for the backend and frontend.

### 1. Backend

```bash
cd backend
npm install
```

Create `backend/config/config.env` and configure the following variables:

```env
PORT=4000
NODE_ENV=development
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_jwt_secret
CLOUDINARY_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
FRONTEND_ORIGIN=http://localhost:3000
GOOGLE_CLIENT_ID=your_google_oauth_web_client_id
```

For the existing email-sending functionality, also configure the SMTP variables:

```env
SMTP_HOST=your_smtp_host
SMTP_PORT=your_smtp_port
SMTP_USER=your_smtp_username
SMTP_PASSWORD=your_smtp_password
SMTP_FROM=your_sender_address
```

Keep environment files private. Never commit them, paste their contents into issues, or share credentials. If `backend/config/config.env` already exists, preserve its existing values and add or update only the required keys.

Start the backend from the `backend` directory:

```bash
npm run dev
```

The local backend listens on the configured `PORT` (normally `4000`). Its root health endpoint is `GET /`.

### 2. Frontend

Open a second terminal:

```bash
cd frontend
npm install
```

Create `frontend/.env.local`:

```env
REACT_APP_API_BASE_URL=http://localhost:4000/api/v1/user
REACT_APP_GOOGLE_CLIENT_ID=your_google_oauth_web_client_id
```

Use the same Google OAuth Web Client ID for the frontend and backend. The client ID is public application configuration; do not put a Google client secret in frontend code or environment variables.

Start the frontend from the `frontend` directory:

```bash
npm start
```

Open `http://localhost:3000` in your browser.

The frontend defaults to `http://localhost:4000/api/v1/user` during local development when `REACT_APP_API_BASE_URL` is unset. Production builds require `REACT_APP_API_BASE_URL` to be an absolute HTTPS URL whose path is exactly `/api/v1/user`. The `prebuild` script validates this configuration before creating the production bundle.

## Google Sign-In configuration

1. Create or select a project in Google Cloud Console.
2. Configure Google Auth Platform for an External audience.
3. Create an OAuth client with application type **Web application**.
4. Add the local frontend origin (for example, `http://localhost:3000`) under **Authorized JavaScript origins**.
5. Add the deployed frontend origin (for example, `https://your-frontend.onrender.com`) after deployment.
6. Use the same OAuth Web Client ID as `GOOGLE_CLIENT_ID` on the backend and `REACT_APP_GOOGLE_CLIENT_ID` in the frontend.

This application uses the Google Identity Services popup flow. It does not use an OAuth redirect URI. While the OAuth app is in Testing status, only Google accounts listed as test users can sign in. Before making Google sign-in available to the general public, review the Google Auth Platform publishing status and any verification requirements that apply to the app.

## Tests and production build

### Backend tests

From the `backend` directory:

```bash
npm test
```

The backend uses Node.js's built-in test runner.

### Frontend tests

From the `frontend` directory:

```bash
CI=true npm test -- --watchAll=false
```

### Frontend production build

Set `REACT_APP_API_BASE_URL` to the deployed backend API URL before building. For example:

```bash
REACT_APP_API_BASE_URL=https://your-backend.onrender.com/api/v1/user npm run build
```

On Windows CMD, set the variable for the command session before running the build:

```cmd
set "REACT_APP_API_BASE_URL=https://your-backend.onrender.com/api/v1/user" && npm run build
```

## Render deployment

This repository contains separate backend and frontend applications. The existing Render services can be configured to deploy from the same Git branch.

### Backend — Render Web Service

- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- Configure the backend environment variables listed in the Backend section above. Set `NODE_ENV=production` and set `FRONTEND_ORIGIN` to the exact deployed frontend origin (including `https://`, with no trailing slash).
- Render provides the `PORT` environment variable for the service.

### Frontend — Render Static Site

- **Root Directory:** `frontend`
- **Build Command:** `npm install && npm run build`
- **Publish Directory:** `build`
- Set `REACT_APP_API_BASE_URL` to the backend URL ending in `/api/v1/user`.
- Set `REACT_APP_GOOGLE_CLIENT_ID` to the same OAuth Web Client ID configured on the backend.
- Add a rewrite rule so React Router routes work on direct navigation and page refresh: source `/*`, destination `/index.html`, action `Rewrite` (HTTP 200).

After the frontend URL is available, add its exact origin to the Google OAuth client's Authorized JavaScript origins and set the same origin as the backend's `FRONTEND_ORIGIN`.

**Email delivery note:** The existing email-sending code uses SMTP. Check the current hosting plan and SMTP provider's network restrictions before relying on email delivery in production. The current user-facing Forgot Password page is a Coming Soon page; the recovery-code flow is planned for a later release.

## License and contributions

This repository is available for review and personal learning. If you plan to reuse or extend it, review the source and configure your own database, Cloudinary account, Google OAuth client, and environment variables. Never commit secrets or production credentials.
