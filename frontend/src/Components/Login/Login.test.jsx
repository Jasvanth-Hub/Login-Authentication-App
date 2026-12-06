import React from "react";
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useDispatch } from "react-redux";
import { googleAuthUser, loginUser } from "../../Actions/User";
import { useNotification } from "../Notification/NotificationContext";
import Login from "./Login";

jest.mock("react-redux", () => ({ useDispatch: jest.fn() }));
jest.mock("../../Actions/User", () => ({ loginUser: jest.fn(), googleAuthUser: jest.fn() }));
jest.mock("../Notification/NotificationContext", () => ({ useNotification: jest.fn() }));
jest.mock("../GoogleSignInButton/GoogleSignInButton", () => ({
  __esModule: true,
  default: ({ onCredential }) => require("react").createElement("button", {
    type: "button",
    onClick: () => onCredential("test-credential"),
  }, "Mock Google sign-in"),
}));

describe("Login notifications", () => {
  const dispatch = jest.fn();
  const notify = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useDispatch.mockReturnValue(dispatch);
    useNotification.mockReturnValue({ notify });
    loginUser.mockReturnValue("login thunk");
  });

  const renderLogin = () => render(<MemoryRouter><Login /></MemoryRouter>);
  const renderLoginRoutes = () => render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<div>Home page</div>} />
      </Routes>
    </MemoryRouter>
  );
  const fillLogin = () => {
    fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "person@example.test" } });
    fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "Testpass1!" } });
  };

  test("notifies on successful login", async () => {
    dispatch.mockResolvedValue({ success: true, message: "Welcome." });
    renderLogin();
    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith("Welcome.", "success"));
    expect(loginUser).toHaveBeenCalledWith("person@example.test", "Testpass1!");
  });

  test("notifies on failed login", async () => {
    dispatch.mockResolvedValue({ success: false, message: "Incorrect password" });
    renderLogin();
    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith("Incorrect password", "error"));
  });

  test("clearly notifies when a Google-only account tries password login", async () => {
    dispatch.mockResolvedValue({
      success: false,
      code: "GOOGLE_ONLY_ACCOUNT",
      message: "This email is registered with Google. Please sign in with Google.",
    });
    renderLogin();
    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith(
      "This email is registered with Google. Please sign in with Google.",
      "error",
    ));
  });

  test("shows a warning for invalid fields without an API request", () => {
    renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Login" }));
    expect(notify).toHaveBeenCalledWith("Email is required.", "warning");
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("rejects weak passwords before dispatching the login request", () => {
    renderLogin();
    fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "person@example.test" } });
    fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "weak" } });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(notify).toHaveBeenCalledWith("Password must be at least 8 characters long.", "warning");
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("rejects email whitespace without silently trimming or dispatching", () => {
    renderLogin();
    fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: " person@example.test" } });
    fireEvent.change(screen.getByPlaceholderText("Password"), { target: { value: "Testpass1!" } });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(notify).toHaveBeenCalledWith("Email cannot contain whitespace.", "warning");
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("Email")).toHaveValue(" person@example.test");
  });

  test("Google sign-in dispatches the credential and navigates on success", async () => {
    googleAuthUser.mockReturnValue("google auth thunk");
    dispatch.mockResolvedValue({ success: true, message: "Signed in with Google." });
    renderLoginRoutes();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mock Google sign-in" }));
    });
    await waitFor(() => expect(screen.getByText("Home page")).toBeInTheDocument());
    expect(googleAuthUser).toHaveBeenCalledWith("test-credential");
    expect(notify).toHaveBeenCalledWith("Signed in with Google.", "success");
  });

  test("failed Google sign-in keeps the user on Login", async () => {
    googleAuthUser.mockReturnValue("google auth thunk");
    dispatch.mockResolvedValue({ success: false, message: "Use the existing sign-in method." });
    renderLoginRoutes();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mock Google sign-in" }));
    });
    await waitFor(() => expect(dispatch).toHaveBeenCalledWith("google auth thunk"));
    expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
    expect(screen.queryByText("Home page")).not.toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });
});
