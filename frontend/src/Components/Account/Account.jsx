import { Avatar, Button, Typography } from "@mui/material";
import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { deleteMyProfile, logoutUser } from "../../Actions/User";
import { disableGoogleAutoSelect } from "../GoogleSignInButton/googleIdentity";
import { useNotification } from '../Notification/NotificationContext';
import "./Account.css";

const Account = () => {



  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { notify } = useNotification();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const { user } = useSelector((state) => state.user);

  const logoutHandler = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const result = await dispatch(logoutUser());
      notify(result.message, result.success ? "success" : "error");
      if (result.success) {
        disableGoogleAutoSelect();
        navigate("/login");
      }
    } catch (_) {
      notify("Logout failed. Please try again.", "error");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const deleteProfileHandler = () => {
    const ok = window.confirm("Are you sure want to delete your Profile.")
    if(ok)
    {
      dispatch(deleteMyProfile()).then((result) => {
        notify(result.message, result.success ? "success" : "error");
      });
    }
  };


  return (
    <>
    
    <div className="account">
      <div className="accountleft">
          <Typography className="hi" variant="h3">Hi {user.name},</Typography>
          <Typography variant="h4">Hope you are doing well ..🙂</Typography>
      </div>
      <div className="accountright">
        <Typography variant="h3"> My profile </Typography>
        <Avatar
          src={user.avatar? user.avatar.url : ""}
          sx={{ height: "8vmax", width: "8vmax" }}
          />

        <Typography className="detail" variant="h4">{user.name}</Typography>


        <Typography className="detail"  variant="h6">Email : {user.email}</Typography>


        {user.authProvider === "conflict" ? (
          <Typography role="alert" align="center">
            This account's sign-in configuration needs support. Please contact support.
          </Typography>
        ) : (
          <Link to="/update/profile">Edit Profile</Link>
        )}

        {user.authProvider !== "google" && user.authProvider !== "conflict" && (
          <Link to="/update/password">Change Password</Link>
        )}


        <Button type="button" variant="contained" onClick={logoutHandler} disabled={isLoggingOut}>
          Logout
        </Button>

        <Link to="/"  ><Button
          variant="text"
          style={{ color: "red" }}
          onClick={deleteProfileHandler}
          >
          Delete My Profile
        </Button></Link>

      </div>
    </div>
     </>
  );
};

export default Account;
