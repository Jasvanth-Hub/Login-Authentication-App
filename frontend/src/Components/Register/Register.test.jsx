import React from "react";
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useDispatch } from "react-redux";
import { googleAuthUser, registerUser } from "../../Actions/User";
import { useNotification } from "../Notification/NotificationContext";
import Register from "./Register";

jest.mock("react-redux", () => ({ useDispatch: jest.fn() }));
jest.mock("../../Actions/User", () => ({ registerUser: jest.fn(), googleAuthUser: jest.fn() }));
jest.mock("../Notification/NotificationContext", () => ({ useNotification: jest.fn() }));
jest.mock("../GoogleSignInButton/GoogleSignInButton", () => ({
  __esModule: true,
  default: ({ onCredential }) => require("react").createElement("button", {
    type: "button",
    onClick: () => onCredential("test-credential"),
  }, "Mock Google sign-up"),
}));

describe("Register notifications", () => {
  const dispatch = jest.fn();
  const notify = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(HTMLFormElement.prototype, "checkValidity").mockReturnValue(true);
    useDispatch.mockReturnValue(dispatch);
    useNotification.mockReturnValue({ notify });
    registerUser.mockReturnValue("register thunk");
  });

  afterEach(() => jest.restoreAllMocks());

  const renderRegister = () => render(<MemoryRouter><Register /></MemoryRouter>);
  const renderRegisterRoutes = () => render(
    <MemoryRouter initialEntries={["/register"]}>
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="/" element={<div>Home page</div>} />
      </Routes>
    </MemoryRouter>
  );
  const fillRegistration = async () => {
    fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "Test User" } });
    fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "person@example.test" } });
    fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "Testpass1!" } });
    const file = new File(["avatar"], "avatar.png", { type: "image/png" });
    fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByAltText("user")).toHaveAttribute("src", expect.stringContaining("data:image/png")));
  };

  test("notifies on successful registration", async () => {
    dispatch.mockResolvedValue({ success: true, message: "Welcome." });
    renderRegister();
    await fillRegistration();
    fireEvent.click(screen.getByRole("button", { name: "Register" }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith("Welcome.", "success"));
    expect(registerUser).toHaveBeenCalledWith("Test User", "person@example.test", "Testpass1!", expect.any(String));
  });

  test("notifies on failed registration", async () => {
    dispatch.mockResolvedValue({ success: false, message: "Email already registered." });
    renderRegister();
    await fillRegistration();
    fireEvent.click(screen.getByRole("button", { name: "Register" }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith("Email already registered.", "error"));
  });

  test("clearly notifies when password registration uses a Google-only email", async () => {
    dispatch.mockResolvedValue({
      success: false,
      code: "GOOGLE_ONLY_ACCOUNT",
      message: "This email is registered with Google. Please sign in with Google.",
    });
    renderRegister();
    await fillRegistration();
    fireEvent.click(screen.getByRole("button", { name: "Register" }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith(
      "This email is registered with Google. Please sign in with Google.",
      "error",
    ));
  });

  test("shows a warning for missing fields without an API request", () => {
    HTMLFormElement.prototype.checkValidity.mockReturnValue(false);
    renderRegister();
    fireEvent.click(screen.getByRole("button", { name: "Register" }));
    expect(notify).toHaveBeenCalledWith("Name is required.", "warning");
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("rejects invalid names before dispatching the registration request", () => {
    renderRegister();
    fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "Test 2" } });
    fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "person@example.test" } });
    fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "Testpass1!" } });
    fireEvent.click(screen.getByRole("button", { name: "Register" }));

    expect(notify).toHaveBeenCalledWith("Name may contain Unicode letters, spaces, apostrophes, and hyphens only.", "warning");
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("Google registration dispatches without requiring the avatar form and navigates on success", async () => {
    googleAuthUser.mockReturnValue("google auth thunk");
    dispatch.mockResolvedValue({ success: true, message: "Account created with Google." });
    renderRegisterRoutes();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mock Google sign-up" }));
    });
    await waitFor(() => expect(screen.getByText("Home page")).toBeInTheDocument());
    expect(googleAuthUser).toHaveBeenCalledWith("test-credential");
    expect(registerUser).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith("Account created with Google.", "success");
  });

  test("failed Google registration stays on Register", async () => {
    googleAuthUser.mockReturnValue("google auth thunk");
    dispatch.mockResolvedValue({ success: false, message: "Use the existing sign-in method." });
    renderRegisterRoutes();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mock Google sign-up" }));
    });
    await waitFor(() => expect(dispatch).toHaveBeenCalledWith("google auth thunk"));
    expect(screen.getByRole("heading", { name: "Register" })).toBeInTheDocument();
    expect(screen.queryByText("Home page")).not.toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });
});
