import "./UpdatePassword.css";
import React, { useEffect, useRef, useState } from "react";
import { Typography, Button } from "@mui/material";
import { useDispatch, useSelector } from "react-redux";
import { UpdatePassword } from "../../Actions/User";
import { useNavigate } from "react-router-dom";
import { useNotification } from '../Notification/NotificationContext';
import { getNotificationSeverity, validateCurrentPassword, validatePassword } from '../../utils/userValidation';


const UpdateUserPassword = () => {
    const user = useSelector((state) => state.user.user);
    const authProvider = user && user.authProvider;
    const notificationSent = useRef(false);
    const [oldPassword, setOldPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { notify } = useNotification();

    const accountMessage = authProvider === "google"
        ? "Google accounts do not have a separate application password. Please manage your password through your Google Account."
        : "This account's sign-in configuration needs support. Please contact support.";

    useEffect(() => {
        if (authProvider === "google" || authProvider === "conflict") {
            if (!notificationSent.current) {
                notify(accountMessage, "error");
                notificationSent.current = true;
            }
        } else {
            notificationSent.current = false;
        }
    }, [authProvider, accountMessage, notify]);

    const submitHandler = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        if (authProvider === "google" || authProvider === "conflict") {
            notify(accountMessage, "error");
            return;
        }
        const validationMessage = validateCurrentPassword(oldPassword) || validatePassword(newPassword);
        if (validationMessage) {
            notify(validationMessage, "warning");
            return;
        }

        setIsSubmitting(true);
        try {
            const result = await dispatch(UpdatePassword(oldPassword, newPassword));
            if (result && result.success) {
                notify(result.message, getNotificationSeverity(result));
                navigate("/account");
            } else {
                notify(result && result.message ? result.message : "Password update failed. Please try again.", getNotificationSeverity(result));
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    if (authProvider === "google" || authProvider === "conflict") {
        return (
            <div className="updatePassword">
                <div className="updatePasswordForm">
                    <Typography variant="h4" style={{ padding: "2vmax" }}>
                        Update Password
                    </Typography>
                    <Typography role="alert" align="center">
                        {accountMessage}
                    </Typography>
                </div>
            </div>
        );
    }

    return (
        <>
            <div className="updatePassword">
                <form className="updatePasswordForm" noValidate onSubmit={submitHandler}>
                    <Typography variant="h4" style={{ padding: "2vmax" }}>
                        Update Password
                    </Typography>

                    <input
                        type="password"
                        placeholder="Old Password"
                        required
                        value={oldPassword}
                        className="updatePasswordInputs"
                        onChange={(e) => setOldPassword(e.target.value)}
                    />

                    <input
                        type="password"
                        placeholder="New Password"
                        required
                        className="updatePasswordInputs"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                    />

                    <div className="updatePasswordButtonRow">
                        <Button
                            type="button"
                            variant="outlined"
                            onClick={() => navigate("/account")}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" variant="outlined" disabled={isSubmitting}>
                            {isSubmitting ? "Updating..." : "Update"}
                        </Button>
                    </div>
                </form>
            </div>
        </>
    );
};

export default UpdateUserPassword;
