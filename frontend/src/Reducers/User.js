import { createReducer } from "@reduxjs/toolkit";

const initialState = {};

export const userReducer = createReducer(initialState, (builder) => {
  builder
    .addCase("LoginRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("LoginError", (state) => {
      state.loading = false;
      state.error = null;
      state.message = null;
      state.success = false;
      state.isAuthenticated = false;
    })
    .addCase("LoginSuccess", (state, action) => {
      state.loading = false;
      state.success = true;
      state.user = action.payload.user;
      state.message = null;
      state.isAuthenticated = true;
      state.error = null;
    })
    .addCase("LoginFailure", (state) => {
      state.loading = false;
      state.error = null;
      state.message = null;
      state.success = false;
      state.isAuthenticated = false;
    })

    .addCase("RegisterRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("RegisterError", (state) => {
      state.loading = false;
      state.error = null;
      state.message = null;
      state.success = false;
      state.isAuthenticated = false;
    })
    .addCase("RegisterSuccess", (state, action) => {
      state.loading = false;
      state.user = action.payload.user;
      state.success = true;
      state.message = null;
      state.error = null;
      state.isAuthenticated = true;
    })
    .addCase("RegisterFailure", (state) => {
      state.loading = false;
      state.message = null;
      state.success = false;
      state.error = null;
      state.isAuthenticated = false;
    })

    .addCase("GoogleAuthRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("GoogleAuthSuccess", (state, action) => {
      state.loading = false;
      state.user = action.payload.user;
      state.success = true;
      state.message = null;
      state.error = null;
      state.isAuthenticated = true;
    })
    .addCase("GoogleAuthFailure", (state) => {
      state.loading = false;
      state.error = null;
      state.message = null;
      state.success = false;
    })

    .addCase("LoadUserRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("LoadUserError", (state) => {
      state.loading = false;
      state.user = null;
      state.error = null;
      state.message = null;
      state.success = false;
      state.isAuthenticated = false;
    })
    .addCase("LoadUserSuccess", (state, action) => {
      state.loading = false;
      state.user = action.payload.user;
      state.success = true;
      state.message = null;
      state.error = null;
      state.isAuthenticated = true;
    })
    .addCase("LoadUserFailure", (state) => {
      state.loading = false;
      state.user = null;
      state.error = null;
      state.message = null;
      state.success = false;
      state.isAuthenticated = false;
    })

    .addCase("LogoutUserRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("LogoutUserSuccess", (state) => {
      state.loading = false;
      state.error = null;
      state.user = null;
      state.success = true;
      state.message = null;
      state.isAuthenticated = false;
    })
    .addCase("LogoutUserFailure", (state) => {
      state.loading = false;
      state.error = null;
      state.isAuthenticated = true;
      state.message = null;
      state.success = false;
    })

    .addCase("UpdateUserRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("UpdateUserSuccess", (state, action) => {
      state.loading = false;
      state.user = action.payload.user;
      state.message = null;
      state.error = null;
      state.isAuthenticated = true;
      state.success = true;
    })
    .addCase("UpdateUserFailure", (state) => {
      state.loading = false;
      state.error = null;
      state.isAuthenticated = true;
      state.message = null;
      state.success = false;
    })

    .addCase("UpdatePasswordRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("UpdatePasswordError", (state) => {
      state.loading = false;
      state.success = false;
      state.message = null;
      state.error = null;
      state.isAuthenticated = true;
    })
    .addCase("UpdatePasswordSuccess", (state) => {
      state.loading = false;
      state.message = null;
      state.error = null;
      state.isAuthenticated = true;
      state.success = true;
    })
    .addCase("UpdatePasswordFailure", (state) => {
      state.loading = false;
      state.error = null;
      state.message = null;
      state.isAuthenticated = true;
      state.success = false;
    })

    .addCase("DeleteProfileRequest", (state) => {
      state.loading = true;
      state.error = null;
      state.message = null;
      state.success = null;
    })
    .addCase("DeleteProfileSuccess", (state) => {
      state.loading = false;
      state.user = null;
      state.message = null;
      state.error = null;
      state.isAuthenticated = false;
      state.success = true;
    })
    .addCase("DeleteProfileFailure", (state) => {
      state.loading = false;
      state.error = null;
      state.message = null;
      state.isAuthenticated = false;
      state.success = false;
    });
});
