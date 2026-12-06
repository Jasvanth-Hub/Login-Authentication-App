import { Avatar, Typography, Button } from "@mui/material";
import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import "./UpdateProfile.css";
import { UpdateUser } from "../../Actions/User";
import { useNavigate } from 'react-router-dom';
import { useNotification } from '../Notification/NotificationContext';
import { getNotificationSeverity, validateEmail, validateName } from '../../utils/userValidation';


const UpdateProfile = () => {
  const { user } = useSelector((state) => state.user);
  const isGoogleOnly = user && user.authProvider === "google";
  const hasAuthStateConflict = user && user.authProvider === "conflict";

  const [name, setName] = useState(user ? user.name : '');
  const [email, setEmail] = useState(user ? user.email : '');
  const [avatar, setAvatar] = useState('');
  const [avatarPrev, setAvatarPrev] = useState(user && user.avatar ? user.avatar.url : '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dispatch = useDispatch();
  const navigate = useNavigate()
  const { notify } = useNotification();


  const handleImageChange = (e) => {
    const file = e.target.files[0];

    const Reader = new FileReader();
    Reader.readAsDataURL(file);

    Reader.onload = () => {
      if (Reader.readyState === 2) {
        setAvatarPrev(Reader.result);

        setAvatar(Reader.result);
      }
    };
  };

  const submitHandler = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (hasAuthStateConflict) {
      notify("This account's sign-in configuration needs support. Please contact support.", "error");
      return;
    }
    if (isGoogleOnly && email !== user.email) {
      notify("Google accounts cannot change their application email here. Please manage your email through your Google Account.", "error");
      return;
    }
    const validationMessage = validateName(name) || validateEmail(email);
    if (validationMessage) {
      notify(validationMessage, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await dispatch(UpdateUser(name, email, avatar));
      if (result && result.success && result.user) {
        notify(result.message, getNotificationSeverity(result));
        navigate('/account');
      } else {
        notify(result && result.message ? result.message : 'Profile update failed. Please try again.', getNotificationSeverity(result));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (hasAuthStateConflict) {
    return (
      <div className="updateProfile" role="alert">
        <Typography>This account's sign-in configuration needs support. Please contact support.</Typography>
      </div>
    );
  }

  return (
    <>
      <div className="updateProfile">
        <form className="updateProfileForm" noValidate onSubmit={submitHandler}>
          <Typography variant="h4" style={{ padding: "2vmax" }}>
            Update Profile
          </Typography>

          <Avatar
            src={avatarPrev}
            alt="User"
            sx={{ height: "10vmax", width: "10vmax" }}
          />

          <input type="file" accept="image/*" onChange={handleImageChange} />

          <input
            type="text"
            value={name}
            placeholder="Name"
            className="updateProfileInputs"
            required
            onChange={(e) => setName(e.target.value)}
          />

          <input
            type="text"
            inputMode="email"
            autoComplete="email"
            placeholder="Email"
            className="updateProfileInputs"
            required
            value={email}
            disabled={Boolean(isGoogleOnly)}
            aria-describedby={isGoogleOnly ? "google-email-edit-notice" : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />

          {isGoogleOnly && (
            <Typography
              id="google-email-edit-notice"
              variant="body2"
              sx={{ width: "min(100%, 28rem)", textAlign: "center", color: "text.secondary", mb: 1 }}
            >
              Google accounts cannot change their application email here. Please manage your email through your Google Account.
            </Typography>
          )}

          <div className="updateProfileButtonRow">
            <Button
              type="button"
              variant="outlined"
              onClick={() => navigate('/account')}
            >
              Cancel
            </Button>
            <Button type="submit" variant="outlined" disabled={isSubmitting}>
              Update
            </Button>
          </div>
        </form>
      </div>
    </>
  );
};

export default UpdateProfile;
