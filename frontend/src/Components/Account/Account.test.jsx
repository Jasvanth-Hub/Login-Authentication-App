import React from "react";
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useDispatch, useSelector } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { deleteMyProfile, logoutUser } from "../../Actions/User";
import { useNotification } from "../Notification/NotificationContext";
import Account from "./Account";

jest.mock("react-redux", () => ({
  useDispatch: jest.fn(),
  useSelector: jest.fn()
}));

jest.mock("../../Actions/User", () => ({
  deleteMyProfile: jest.fn(),
  logoutUser: jest.fn()
}));

jest.mock("../Notification/NotificationContext", () => ({
  useNotification: jest.fn()
}));

describe("Account logout", () => {
  const dispatch = jest.fn();
  const notify = jest.fn();
  const logoutAction = { type: "logout-thunk" };

  beforeEach(() => {
    jest.clearAllMocks();
    useDispatch.mockReturnValue(dispatch);
    useSelector.mockImplementation((selector) => selector({
      user: {
        user: { name: "Person", email: "person@example.test", avatar: null },
        isAuthenticated: true
      }
    }));
    useNotification.mockReturnValue({ notify });
    logoutUser.mockReturnValue(logoutAction);
    deleteMyProfile.mockReturnValue({ type: "delete-thunk" });
    dispatch.mockImplementation((action) => action);
  });

  afterEach(() => {
    delete window.google;
  });

  const renderAccount = () => render(
    <MemoryRouter initialEntries={["/account"]}>
      <Routes>
        <Route path="/account" element={<Account />} />
        <Route path="/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>
  );

  test("waits for successful logout before navigating and blocks duplicate requests", async () => {
    const disableAutoSelect = jest.fn();
    window.google = { accounts: { id: { disableAutoSelect } } };
    let resolveRequest;
    const pendingRequest = new Promise((resolve) => { resolveRequest = resolve; });
    dispatch.mockReturnValue(pendingRequest);
    renderAccount();

    const logoutButton = screen.getByRole("button", { name: "Logout" });
    fireEvent.click(logoutButton);

    expect(logoutUser).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(logoutButton).toBeDisabled();
    fireEvent.click(logoutButton);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
    expect(screen.getByText("My profile")).toBeInTheDocument();

    resolveRequest({ success: true, message: "Logged out." });

    await waitFor(() => expect(screen.getByText("Login page")).toBeInTheDocument());
    expect(notify).toHaveBeenCalledWith("Logged out.", "success");
    expect(disableAutoSelect).toHaveBeenCalledTimes(1);
  });

  test("failed logout stays on Account and displays the error notification", async () => {
    dispatch.mockResolvedValue({ success: false, message: "Logout failed." });
    renderAccount();

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith("Logout failed.", "error"));
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
    expect(screen.getByText("My profile")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Logout" })).toBeEnabled();
  });

  test("Google-only account can edit profile but is not offered password change", () => {
    useSelector.mockImplementation((selector) => selector({
      user: {
        user: { name: "Person", email: "person@gmail.com", avatar: null, authProvider: "google" },
        isAuthenticated: true,
      },
    }));
    renderAccount();

    expect(screen.getByRole("link", { name: "Edit Profile" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Change Password" })).not.toBeInTheDocument();
  });

  test("Gmail password account retains profile and password features", () => {
    useSelector.mockImplementation((selector) => selector({
      user: {
        user: { name: "Person", email: "person@gmail.com", avatar: null, authProvider: "password" },
        isAuthenticated: true,
      },
    }));
    renderAccount();

    expect(screen.getByRole("link", { name: "Edit Profile" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Change Password" })).toBeInTheDocument();
  });

  test("conflicting authentication state exposes no profile or password edit links", () => {
    useSelector.mockImplementation((selector) => selector({
      user: {
        user: { name: "Person", email: "person@gmail.com", avatar: null, authProvider: "conflict" },
        isAuthenticated: true,
      },
    }));
    renderAccount();

    expect(screen.getByRole("alert")).toHaveTextContent("sign-in configuration needs support");
    expect(screen.queryByRole("link", { name: "Edit Profile" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Change Password" })).not.toBeInTheDocument();
  });
});
