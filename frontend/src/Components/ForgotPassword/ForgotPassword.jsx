
import React from "react";
import { Link } from "react-router-dom";
import "./ForgotPassword.css";

const ForgotPassword = () => {
  return (
    <div className="forgotPasswordPage">
      <div className="forgotPasswordCard">
        <h1>Forgot Password?</h1>

        <p className="forgotPasswordStatus">Coming Soon</p>

        <p className="forgotPasswordMessage">
          Sorry, password recovery is temporarily unavailable.
          We're working on bringing this feature back soon.
        </p>

        <Link to="/login" className="forgotPasswordBack">
          Back to Login
        </Link>
      </div>
    </div>
  );
};

export default ForgotPassword;
