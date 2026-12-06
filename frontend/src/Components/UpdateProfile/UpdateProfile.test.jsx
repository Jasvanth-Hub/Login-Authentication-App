import React from "react";
import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { UpdateUser } from "../../Actions/User";
import UpdateProfile from "./UpdateProfile";
import { useNotification } from "../Notification/NotificationContext";

jest.mock("react-redux", () => ({
  useDispatch: jest.fn(),
  useSelector: jest.fn()
}));

jest.mock("react-router-dom", () => ({
  useNavigate: jest.fn()
}));

jest.mock("../../Actions/User", () => ({
  UpdateUser: jest.fn()
}));

jest.mock("../Notification/NotificationContext", () => ({
  useNotification: jest.fn()
}));

describe("UpdateProfile navigation", () => {
  const mockDispatch = jest.fn();
  const mockNavigate = jest.fn();
  const mockNotify = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useDispatch.mockReturnValue(mockDispatch);
    useNavigate.mockReturnValue(mockNavigate);
    useNotification.mockReturnValue({ notify: mockNotify });
    useSelector.mockImplementation((selector) => selector({
      user: {
        user: {
          name: "Current Name",
          email: "current@example.test",
          avatar: { url: "current-avatar" },
          authProvider: "password"
        }
      },
      error: null
    }));
    mockDispatch.mockImplementation((action) => action);
  });

  test("Cancel navigates without dispatching an update", () => {
    render(<UpdateProfile />);

    const cancelButton = screen.getByRole("button", { name: "Cancel" });
    const updateButton = screen.getByRole("button", { name: "Update" });
    expect(cancelButton.type).toBe("button");
    expect(updateButton.type).toBe("submit");
    expect(cancelButton.parentElement).toBe(updateButton.parentElement);

    fireEvent.click(cancelButton);

    expect(mockNavigate).toHaveBeenCalledWith("/account");
    expect(UpdateUser).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("Update still dispatches the profile update and navigates after success", async () => {
    const updatedUser = {
      name: "Updated Name",
      email: "updated@example.test",
      avatar: { url: "current-avatar" }
    };
    UpdateUser.mockReturnValue({ success: true, message: "Profile updated.", user: updatedUser });
    render(<UpdateProfile />);

    fireEvent.change(screen.getByPlaceholderText("Name"), {
      target: { value: "Updated Name" }
    });
    fireEvent.change(screen.getByPlaceholderText("Email"), {
      target: { value: "updated@example.test" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() => {
      expect(UpdateUser).toHaveBeenCalledWith("Updated Name", "updated@example.test", "");
      expect(mockNavigate).toHaveBeenCalledWith("/account");
      expect(mockNotify).toHaveBeenCalledWith("Profile updated.", "success");
    });
  });

  test("shows profile errors without navigating", async () => {
    UpdateUser.mockReturnValue({ success: false, message: "Email is already in use." });
    render(<UpdateProfile />);

    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith("Email is already in use.", "error"));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("rejects invalid profile names before dispatching an API action", () => {
    render(<UpdateProfile />);
    fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "Current Name!" } });
    fireEvent.click(screen.getByRole("button", { name: "Update" }));

    expect(mockNotify).toHaveBeenCalledWith("Name may contain Unicode letters, spaces, apostrophes, and hyphens only.", "warning");
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("Google-only users cannot edit their email and see the reason", () => {
    useSelector.mockImplementation((selector) => selector({
      user: {
        user: {
          name: "Google User",
          email: "person@gmail.com",
          avatar: null,
          authProvider: "google",
        },
      },
    }));
    render(<UpdateProfile />);

    expect(screen.getByPlaceholderText("Email")).toBeDisabled();
    expect(screen.getByText("Google accounts cannot change their application email here. Please manage your email through your Google Account.")).toBeInTheDocument();
  });

  test("conflicting authentication state does not render editable profile fields", () => {
    useSelector.mockImplementation((selector) => selector({
      user: {
        user: { name: "Conflicted User", email: "person@example.test", authProvider: "conflict" },
      },
    }));
    render(<UpdateProfile />);

    expect(screen.getByRole("alert")).toHaveTextContent("sign-in configuration needs support");
    expect(screen.queryByPlaceholderText("Email")).not.toBeInTheDocument();
    expect(mockDispatch).not.toHaveBeenCalled();
  });
});
