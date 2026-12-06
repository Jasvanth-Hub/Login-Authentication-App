import React from "react";
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { UpdatePassword } from "../../Actions/User";
import UpdateUserPassword from "./UpdatePassword";
import { useNotification } from "../Notification/NotificationContext";

jest.mock("react-redux", () => ({
  useDispatch: jest.fn(),
  useSelector: jest.fn(),
}));

jest.mock("react-router-dom", () => ({
  useNavigate: jest.fn()
}));

jest.mock("../../Actions/User", () => ({
  UpdatePassword: jest.fn()
}));

jest.mock("../Notification/NotificationContext", () => ({
  useNotification: jest.fn()
}));

describe("UpdateUserPassword", () => {
  const mockDispatch = jest.fn();
  const mockNavigate = jest.fn();
  const mockNotify = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useDispatch.mockReturnValue(mockDispatch);
    useSelector.mockImplementation((selector) => selector({
      user: { user: { authProvider: "password" } },
    }));
    useNavigate.mockReturnValue(mockNavigate);
    useNotification.mockReturnValue({ notify: mockNotify });
    UpdatePassword.mockReturnValue({ type: "UpdatePasswordRequest" });
    mockDispatch.mockResolvedValue(null);
  });

  test("successful update navigates with a success message", async () => {
    mockDispatch.mockResolvedValue({ success: true, message: "Password updated." });
    render(<UpdateUserPassword />);

    fireEvent.change(screen.getByPlaceholderText("Old Password"), {
      target: { value: "current-password" }
    });
    fireEvent.change(screen.getByPlaceholderText("New Password"), {
      target: { value: "NewExact2!" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/account"));
    expect(mockNotify).toHaveBeenCalledWith("Password updated.", "success");
    expect(UpdatePassword).toHaveBeenCalledWith("current-password", "NewExact2!");
  });

  test("backend failure is notified and keeps the form open", async () => {
    mockDispatch.mockResolvedValue({ success: false, message: "Incorrect old password" });
    render(<UpdateUserPassword />);
    fireEvent.change(screen.getByPlaceholderText("Old Password"), { target: { value: "current" } });
    fireEvent.change(screen.getByPlaceholderText("New Password"), { target: { value: "NewExact2!" } });

    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith("Incorrect old password", "error"));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("Cancel navigates without dispatching a password update", () => {
    render(<UpdateUserPassword />);

    const cancelButton = screen.getByRole("button", { name: "Cancel" });
    const updateButton = screen.getByRole("button", { name: "Update" });
    expect(cancelButton.type).toBe("button");
    expect(updateButton.type).toBe("submit");
    expect(cancelButton.parentElement).toBe(updateButton.parentElement);

    fireEvent.click(cancelButton);

    expect(mockNavigate).toHaveBeenCalledWith("/account");
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(UpdatePassword).not.toHaveBeenCalled();
  });

  test("prevents duplicate submissions while a request is pending", async () => {
    let resolveRequest;
    mockDispatch.mockReturnValue(new Promise((resolve) => {
      resolveRequest = resolve;
    }));
    render(<UpdateUserPassword />);
    fireEvent.change(screen.getByPlaceholderText("Old Password"), { target: { value: "current" } });
    fireEvent.change(screen.getByPlaceholderText("New Password"), { target: { value: "NewExact2!" } });

    const updateButton = screen.getByRole("button", { name: "Update" });
    fireEvent.click(updateButton);
    expect(await screen.findByRole("button", { name: "Updating..." })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Updating..." }));
    expect(mockDispatch).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRequest(null);
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Update" })).toBeEnabled());
  });

  test("rejects a weak new password before dispatching the update", () => {
    render(<UpdateUserPassword />);
    fireEvent.change(screen.getByPlaceholderText("Old Password"), { target: { value: "CurrentExact1!" } });
    fireEvent.change(screen.getByPlaceholderText("New Password"), { target: { value: "weak" } });
    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    expect(mockNotify).toHaveBeenCalledWith("Password must be at least 8 characters long.", "warning");
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("Google-only users cannot access the password form or submit a password update", async () => {
    useSelector.mockImplementation((selector) => selector({
      user: { user: { authProvider: "google" } },
    }));
    render(<UpdateUserPassword />);

    const message = "Google accounts do not have a separate application password. Please manage your password through your Google Account.";
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByPlaceholderText("Old Password")).not.toBeInTheDocument();
    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith(message, "error"));
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(UpdatePassword).not.toHaveBeenCalled();
  });
});
