import React from "react";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { NotificationProvider } from "../Notification/NotificationContext";

const previousClientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;
const previousNodeEnvironment = process.env.NODE_ENV;
process.env.NODE_ENV = "development";
delete process.env.REACT_APP_GOOGLE_CLIENT_ID;
const GoogleSignInButton = require("./GoogleSignInButton").default;

afterAll(() => {
  if (previousClientId === undefined) delete process.env.REACT_APP_GOOGLE_CLIENT_ID;
  else process.env.REACT_APP_GOOGLE_CLIENT_ID = previousClientId;
  process.env.NODE_ENV = previousNodeEnvironment;
});

test("missing client ID shows a development setup notice without loading the SDK", () => {
  render(<NotificationProvider><GoogleSignInButton mode="signin" onCredential={jest.fn()} /></NotificationProvider>);

  expect(screen.getByRole("status")).toHaveTextContent("REACT_APP_GOOGLE_CLIENT_ID");
  expect(document.getElementById("google-identity-services-sdk")).toBeNull();
});
