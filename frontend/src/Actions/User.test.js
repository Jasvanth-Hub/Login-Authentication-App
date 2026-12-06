import axios from "axios";
import { googleAuthUser, loadUser, loginUser, logoutUser, registerUser, UpdatePassword } from "./User";
import { userReducer } from "../Reducers/User";

jest.mock("axios", () => ({
  post: jest.fn(),
  put: jest.fn(),
  get: jest.fn()
}));

describe("UpdatePassword action", () => {
  const dispatch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("returns response data and dispatches success for HTTP 200", async () => {
    const responseData = { success: true, message: "Password updated." };
    axios.put.mockResolvedValue({ status: 200, data: responseData });

    await expect(UpdatePassword("old", "new")(dispatch)).resolves.toEqual({
      success: true,
      message: responseData.message
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "UpdatePasswordSuccess", payload: responseData });
  });

  test("dispatches backend failure and resolves null for unsuccessful responses", async () => {
    const responseData = { success: false, message: "Current password is incorrect." };
    axios.put.mockResolvedValue({ status: 400, data: responseData });

    await expect(UpdatePassword("old", "new")(dispatch)).resolves.toEqual({
      success: false,
      message: responseData.message
    });
    expect(dispatch).toHaveBeenCalledWith({
      type: "UpdatePasswordFailure",
      payload: responseData.message
    });
  });

  test("uses a safe fallback when a network error has no backend response", async () => {
    axios.put.mockRejectedValue(new Error("network detail"));

    await expect(UpdatePassword("old", "new")(dispatch)).resolves.toEqual({
      success: false,
      message: "Password update failed. Please try again."
    });
    expect(dispatch).toHaveBeenCalledWith({
      type: "UpdatePasswordFailure",
      payload: "Password update failed. Please try again."
    });
  });

  test("request clears old messages and failure resets loading", () => {
    const requested = userReducer({
      loading: false,
      error: "previous error",
      message: "previous message",
      success: false,
      isAuthenticated: true
    }, { type: "UpdatePasswordRequest" });

    expect(requested).toMatchObject({
      loading: true,
      error: null,
      message: null,
      success: null
    });

    const failed = userReducer(requested, {
      type: "UpdatePasswordFailure",
      payload: "Password update failed."
    });
    expect(failed).toMatchObject({
      loading: false,
      error: null,
      isAuthenticated: true,
      success: false
    });
  });

  test("login handles unauthorized responses and returns a safe result", async () => {
    axios.post.mockResolvedValue({
      status: 401,
      data: { success: false, message: "Incorrect password" }
    });

    await expect(loginUser("person@example.test", "test-password")(dispatch)).resolves.toEqual({
      success: false,
      message: "Incorrect password"
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "LoginFailure", payload: "Incorrect password" });
  });

  test("preserves the Google-only password-login code and exact message", async () => {
    const message = "This email is registered with Google. Please sign in with Google.";
    axios.post.mockResolvedValue({
      status: 409,
      data: { success: false, code: "GOOGLE_ONLY_ACCOUNT", message },
    });

    await expect(loginUser("person@gmail.com", "ValidPass1!")(dispatch)).resolves.toEqual({
      success: false,
      code: "GOOGLE_ONLY_ACCOUNT",
      message,
    });
  });

  test("registration handles conflict responses and preserves the backend message", async () => {
    axios.post.mockResolvedValue({
      status: 409,
      data: { success: false, message: "User already exists" }
    });

    await expect(registerUser("Person", "person@example.test", "test-password", "")(dispatch)).resolves.toEqual({
      success: false,
      message: "User already exists"
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "RegisterFailure", payload: "User already exists" });
  });

  test("Google auth posts the credential with the required request marker and cookies", async () => {
    const responseData = {
      success: true,
      user: { name: "Google User", email: "person@example.test", avatar: null },
      message: "Signed in with Google.",
    };
    axios.post.mockResolvedValue({ status: 200, data: responseData });

    await expect(googleAuthUser("test-credential")(dispatch)).resolves.toEqual({
      success: true,
      message: "Signed in with Google.",
    });
    expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/user\/google$/),
      { credential: "test-credential" },
      expect.objectContaining({
        withCredentials: true,
        headers: expect.objectContaining({ "x-auth-request": "google-sign-in" }),
      })
    );
    expect(dispatch).toHaveBeenCalledWith({ type: "GoogleAuthSuccess", payload: responseData });
    expect(localStorage.length).toBe(0);
  });

  test("Google auth failure does not overwrite authenticated user state", async () => {
    const user = { name: "Existing User" };
    axios.post.mockResolvedValue({ status: 409, data: { success: false, code: "ACCOUNT_CONFLICT", message: "Use existing sign-in method." } });

    await expect(googleAuthUser("test-credential")(dispatch)).resolves.toEqual({
      success: false,
      code: "ACCOUNT_CONFLICT",
      message: "Use existing sign-in method.",
    });
    const failed = userReducer({ user, isAuthenticated: true, loading: true }, {
      type: "GoogleAuthFailure",
      payload: "Use existing sign-in method.",
    });
    expect(failed).toMatchObject({ user, isAuthenticated: true, loading: false });
  });

  test("preserves the password-account Google-auth code and exact message", async () => {
    const message = "This email is already registered with a password. Please sign in with your email and password.";
    axios.post.mockResolvedValue({
      status: 409,
      data: { success: false, code: "PASSWORD_ACCOUNT_GOOGLE_AUTH", message },
    });

    await expect(googleAuthUser("test-credential")(dispatch)).resolves.toEqual({
      success: false,
      code: "PASSWORD_ACCOUNT_GOOGLE_AUTH",
      message,
    });
  });

  test("missing Google credential fails without making an API request", async () => {
    axios.post.mockClear();
    await expect(googleAuthUser("")(dispatch)).resolves.toMatchObject({ success: false });
    expect(axios.post).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "GoogleAuthFailure" }));
  });

  test("logout sends credentialed request and clears Redux state on success", async () => {
    const responseData = { success: true, message: "Logged out." };
    axios.get.mockResolvedValue({ status: 200, data: responseData });

    await expect(logoutUser()(dispatch)).resolves.toEqual({
      success: true,
      message: "Logged out."
    });
    expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/api\/v1\/user\/logout$/), {
      withCredentials: true
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "LogoutUserSuccess", payload: responseData });

    const loggedOut = userReducer({
      loading: true,
      user: { name: "Person" },
      isAuthenticated: true
    }, { type: "LogoutUserSuccess", payload: responseData });
    expect(loggedOut).toMatchObject({ loading: false, user: null, isAuthenticated: false });
  });

  test("failed logout preserves authenticated Redux user state", async () => {
    const responseData = { success: false, message: "Please login first." };
    const user = { name: "Person" };
    axios.get.mockResolvedValue({ status: 401, data: responseData });

    await expect(logoutUser()(dispatch)).resolves.toEqual({
      success: false,
      message: "Please login first."
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "LogoutUserFailure", payload: "Please login first." });

    const failed = userReducer({ loading: true, user, isAuthenticated: true }, {
      type: "LogoutUserFailure",
      payload: "Please login first."
    });
    expect(failed).toMatchObject({ loading: false, user, isAuthenticated: true });
  });

  test("session restoration still hydrates Redux from the authenticated profile", async () => {
    const user = { name: "Person", email: "person@example.test", avatar: null };
    const responseData = { success: true, user };
    axios.get.mockResolvedValue({ status: 200, data: responseData });

    await expect(loadUser()(dispatch)).resolves.toEqual({ success: true, user });
    expect(dispatch).toHaveBeenCalledWith({ type: "LoadUserSuccess", payload: responseData });
  });

  test("does not surface server exception details to the caller", async () => {
    axios.post.mockRejectedValue({
      response: { status: 500, data: { message: "internal exception details" } }
    });

    await expect(loginUser("person@example.test", "test-password")(dispatch)).resolves.toEqual({
      success: false,
      message: "Login failed. Please check your details and try again."
    });
  });

  test("preserves validation markers so forms can show warning notifications", async () => {
    axios.post.mockResolvedValue({
      status: 400,
      data: { success: false, code: "VALIDATION_ERROR", message: "Password must include a number." }
    });

    await expect(loginUser("person@example.test", "ValidPass1!")(dispatch)).resolves.toEqual({
      success: false,
      code: "VALIDATION_ERROR",
      message: "Password must include a number."
    });
  });

  test.each([
    ["LoginFailure", "LoginRequest"],
    ["RegisterFailure", "RegisterRequest"],
    ["UpdateUserFailure", "UpdateUserRequest"],
    ["UpdatePasswordFailure", "UpdatePasswordRequest"],
    ["LogoutUserFailure", "LogoutUserRequest"],
    ["DeleteProfileFailure", "DeleteProfileRequest"],
  ])("%s resets pending loading", (failureType, requestType) => {
    const loading = userReducer(undefined, { type: requestType });
    const settled = userReducer(loading, { type: failureType, payload: "safe error" });
    expect(settled.loading).toBe(false);
  });
});

describe("expired session restoration", () => {
  const dispatch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("401 from session restoration clears authentication and stale user state", async () => {
    axios.get.mockResolvedValue({
      status: 401,
      data: { success: false, message: "Please login first." }
    });

    await expect(loadUser()(dispatch)).resolves.toEqual({
      success: false,
      message: "Please login first."
    });
    expect(dispatch).toHaveBeenCalledWith({
      type: "LoadUserError",
      payload: "Please login first."
    });

    const failed = userReducer({
      loading: true,
      user: { name: "Stale User" },
      isAuthenticated: true
    }, { type: "LoadUserError", payload: "Please login first." });
    expect(failed).toMatchObject({
      loading: false,
      user: null,
      isAuthenticated: false
    });
  });
});
