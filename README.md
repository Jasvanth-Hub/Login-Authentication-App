# Basic Login Authentication System

## Description
This project is a basic login authentication system designed to provide a secure, user-friendly interface for user registration, authentication, and secure storage of user-uploaded photos. It is built using the MERN stack (MongoDB, Express.js, React.js, Node.js) on the backend and utilizes React and Redux Toolkit for the frontend. The system implements advanced encryption techniques for password security, token-based authentication, and rigorous error handling to ensure reliability.

## Key Features

### 🔑 User Registration & Authentication
- **Stack**: MERN (MongoDB, Express.js, React.js, Node.js)
- **Description**: The application allows users to securely sign up and log in. It utilizes **bcrypt** for hashing passwords, ensuring that user credentials are securely stored and handled. The system provides robust authentication mechanisms to protect against unauthorized access.

### 🔒 Token-Based Authentication
- **Frontend Technologies**: React.js, Redux, Redux Toolkit
- **Description**: Token-based authentication is implemented to maintain secure user sessions. Upon successful login, an authentication token is generated and stored securely. Session management is handled through cookies, which have expiration settings to automatically terminate expired sessions, ensuring that user access remains secure at all times.

### 🔐 Secured Data Storage
- **Technology**: Cloudinary
- **Description**: The system uses **Cloudinary** for securely storing user-uploaded images. Cloudinary's secure storage protocols ensure that all images are protected with top-notch security measures, giving users confidence that their data is safe.

### 🛠️ Error Handling & Testing
- **Description**: Comprehensive error handling mechanisms are in place to effectively manage various scenarios such as invalid user input, server errors, and connection issues. The system is thoroughly tested to cover both positive and negative cases, ensuring that it remains reliable under different conditions and handles exceptions gracefully.

## Getting Started

### Prerequisites
- **Node.js**: Ensure that Node.js is installed on your machine.
- **MongoDB**: Install MongoDB locally or set up a MongoDB Atlas account for cloud-based storage.
- **Cloudinary**: Create an account on Cloudinary for secure image storage.

### Clone the Repository
To get started, clone the repository:

```bash
git clone https://github.com/your-username/project-name.git
```

### Frontend Setup
1. Navigate to the project directory:
```bash 
  cd project-name
```
3. Navigate to the frontend directory:
```bash 
  cd frontend
```
4. Install frontend dependencies:
```bash 
  npm install
```
5. Start the frontend development server:
```bash 
  npm start
```

### Backend Setup
1. Navigate to the backend directory:
 ```bash 
  cd ../backend
 ```
3. Install backend dependencies:
```bash 
  npm install
```
4. Configure backend environment variables in `backend/config/config.env`. The application resolves this file relative to its source directory, so the command's working directory does not affect it. If the file already exists, preserve its current settings and add only missing keys. Configure:

  - `PORT`
  - `MONGO_URI`
  - `JWT_SECRET`
  - `CLOUDINARY_NAME`
  - `CLOUDINARY_API_KEY`
  - `CLOUDINARY_API_SECRET`
  - `FRONTEND_ORIGIN` (the exact deployed frontend origin; production CORS allows this origin only)
  - `GOOGLE_CLIENT_ID` (the Google OAuth web client ID used by the backend to verify ID-token audiences)
  - `SMTP_HOST`
  - `SMTP_PORT`
  - `SMTP_USER`
  - `SMTP_PASSWORD`
  - `SMTP_FROM`

   SMTP settings are needed for email delivery. Never commit environment files or share their values.

5. Start the backend development server:
  ```bash 
  npm run dev
  ```

### Frontend API Configuration
The frontend reads `REACT_APP_API_BASE_URL` at build time. Set it to an absolute HTTP or HTTPS backend API URL whose path is exactly `/api/v1/user` (trailing slashes are removed). Production builds require this variable and require HTTPS; localhost and other loopback hosts are rejected. The `prebuild` check runs before CRA creates the production bundle.

For local development with `npm start`, an unset `REACT_APP_API_BASE_URL` defaults to `http://localhost:5000/api/v1/user`. You can set it in a frontend development environment file when using a different local backend address. On Render, configure `REACT_APP_API_BASE_URL` for the frontend build and `FRONTEND_ORIGIN` for the backend service with the exact frontend origin. Do not use a wildcard production CORS origin.

### Google Sign-In Configuration
The frontend uses the official Google Identity Services button. Configure `REACT_APP_GOOGLE_CLIENT_ID` in `frontend/.env.local` for local development and in the frontend build environment on Render. It must use the same Google OAuth web client ID configured as backend `GOOGLE_CLIENT_ID`. The client ID is public application configuration; do not put a Google client secret in frontend files. If this frontend variable is unset, email/password login and registration remain available; development displays a setup notice and production omits the Google button.

In Google Cloud Console, configure the OAuth client as a Web application and add the exact local and deployed frontend origins under Authorized JavaScript origins. Configure the backend verification audience with the matching client ID. No redirect URI is used by this popup flow.

## Running the Application
Once both frontend and backend servers are running, open your browser and navigate to `http://localhost:3000` to access the application.


## Technologies Used
- **Frontend**: React.js, Redux, Redux Toolkit, Axios
- **Backend**: Node.js, Express.js, MongoDB, Mongoose
- **Security**: Bcrypt, JWT (JSON Web Token)
- **Storage**: Cloudinary for image storage
- **Testing**: Jest, React Testing Library (optional)

## Contributions
Feel free to fork this project and submit pull requests. For significant changes, please open an issue first to discuss what you would like to modify.
