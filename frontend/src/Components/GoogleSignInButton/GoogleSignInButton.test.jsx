import React from "react";
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NotificationProvider } from "../Notification/NotificationContext";

process.env.REACT_APP_GOOGLE_CLIENT_ID = "frontend-test-client-id";
const GoogleSignInButton = require("./GoogleSignInButton").default;
const { resetGoogleIdentityForTests } = require("./googleIdentity");

const setupGoogle = () => {
  const initialize = jest.fn();
  const renderButton = jest.fn((container, config) => {
    const button = document.createElement("button");
    button.textContent = config.text;
    container.appendChild(button);
  });
  window.google = { accounts: { id: { initialize, renderButton } } };
  return { initialize, renderButton };
};

describe("GoogleSignInButton", () => {
  beforeEach(() => resetGoogleIdentityForTests());
  afterEach(() => resetGoogleIdentityForTests());

  test.each([
    ["signin", "signin_with"],
    ["signup", "signup_with"],
  ])("renders the official %s button configuration", async (mode, text) => {
    const api = setupGoogle();
    render(<NotificationProvider><GoogleSignInButton mode={mode} onCredential={jest.fn()} /></NotificationProvider>);

    await waitFor(() => expect(api.renderButton).toHaveBeenCalledTimes(1));
    expect(api.initialize).toHaveBeenCalledTimes(1);
    expect(api.renderButton.mock.calls[0][1]).toMatchObject({
      type: "standard",
      text,
      size: "large",
      shape: "rectangular",
    });
  });

  test("unregisters on unmount and safely renders again without reinitializing GIS", async () => {
    const api = setupGoogle();
    const first = render(<NotificationProvider><GoogleSignInButton mode="signin" onCredential={jest.fn()} /></NotificationProvider>);
    await waitFor(() => expect(api.renderButton).toHaveBeenCalledTimes(1));
    first.unmount();

    render(<NotificationProvider><GoogleSignInButton mode="signup" onCredential={jest.fn()} /></NotificationProvider>);
    await waitFor(() => expect(api.renderButton).toHaveBeenCalledTimes(2));
    expect(api.initialize).toHaveBeenCalledTimes(1);
  });

  test("rejects missing credentials and reports a safe notification", async () => {
    const api = setupGoogle();
    const onCredential = jest.fn();
    render(<NotificationProvider><GoogleSignInButton mode="signin" onCredential={onCredential} /></NotificationProvider>);
    await waitFor(() => expect(api.initialize).toHaveBeenCalledTimes(1));

    act(() => api.initialize.mock.calls[0][0].callback({}));
    expect(await screen.findByText("Google did not return a valid sign-in credential.")).toBeInTheDocument();
    expect(onCredential).not.toHaveBeenCalled();
  });

  test("submits a credential only once while pending", async () => {
    const api = setupGoogle();
    let finishRequest;
    const onCredential = jest.fn(() => new Promise((resolve) => { finishRequest = resolve; }));
    render(<NotificationProvider><GoogleSignInButton mode="signin" onCredential={onCredential} /></NotificationProvider>);
    await waitFor(() => expect(api.initialize).toHaveBeenCalledTimes(1));
    const callback = api.initialize.mock.calls[0][0].callback;

    act(() => {
      callback({ credential: "test-credential" });
      callback({ credential: "test-credential" });
    });
    expect(onCredential).toHaveBeenCalledTimes(1);
    expect(onCredential).toHaveBeenCalledWith("test-credential");
    expect(screen.getByText("Signing in…")).toHaveAttribute("role", "status");

    await act(async () => finishRequest({ success: true }));
    await waitFor(() => expect(screen.queryByText("Signing in…")).not.toBeInTheDocument());
  });

  test("displays the backend authentication failure through global notifications", async () => {
    const api = setupGoogle();
    const onCredential = jest.fn().mockResolvedValue({
      success: false,
      code: "ACCOUNT_CONFLICT",
      message: "Use the existing sign-in method.",
    });
    render(<NotificationProvider><GoogleSignInButton mode="signin" onCredential={onCredential} /></NotificationProvider>);
    await waitFor(() => expect(api.initialize).toHaveBeenCalledTimes(1));

    await act(async () => api.initialize.mock.calls[0][0].callback({ credential: "test-credential" }));
    expect(await screen.findByText("Use the existing sign-in method.")).toBeInTheDocument();
  });

  test("shows a safe availability message if the SDK cannot load", async () => {
    delete window.google;
    const view = render(<NotificationProvider><GoogleSignInButton mode="signin" onCredential={jest.fn()} /></NotificationProvider>);
    const script = document.getElementById("google-identity-services-sdk");
    act(() => script.dispatchEvent(new Event("error")));

    expect(await screen.findByText("Google sign-in is temporarily unavailable.")).toBeInTheDocument();
    expect(view.container).not.toHaveTextContent("frontend-test-client-id");
  });
});
