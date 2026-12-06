import React from "react";
import "@testing-library/jest-dom";
import { fireEvent, render, screen, act, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { NotificationProvider, useNotification } from "./NotificationContext";

const NotificationControls = () => {
  const { notify } = useNotification();
  return (
    <>
      <button onClick={() => notify("Saved.", "success")}>Show success</button>
      <button onClick={() => notify("Failed.", "error")}>Show error</button>
      <button onClick={() => notify("Check this field.", "warning")}>Show warning</button>
      <Link to="/second">Continue</Link>
    </>
  );
};

const renderNotificationRoutes = () => render(
  <MemoryRouter initialEntries={["/first"]}>
    <NotificationProvider>
      <Routes>
        <Route path="/first" element={<><NotificationControls /><p>First page</p></>} />
        <Route path="/second" element={<><NotificationControls /><p>Second page</p></>} />
      </Routes>
    </NotificationProvider>
  </MemoryRouter>
);

describe("NotificationProvider", () => {
  test.each([
    ["success", "Show success", "Saved.", "MuiAlert-filledSuccess"],
    ["error", "Show error", "Failed.", "MuiAlert-filledError"],
    ["warning", "Show warning", "Check this field.", "MuiAlert-filledWarning"],
  ])("shows %s notifications", (_severity, button, message, className) => {
    renderNotificationRoutes();
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("alert")).toHaveClass(className);
  });

  test("automatically dismisses after four seconds", async () => {
    jest.useFakeTimers();
    renderNotificationRoutes();
    fireEvent.click(screen.getByRole("button", { name: "Show success" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(4000);
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  test("can be closed manually", async () => {
    renderNotificationRoutes();
    fireEvent.click(screen.getByRole("button", { name: "Show error" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  test("remains visible across route navigation and a newer notification replaces it", () => {
    renderNotificationRoutes();
    fireEvent.click(screen.getByRole("button", { name: "Show success" }));
    fireEvent.click(screen.getByRole("link", { name: "Continue" }));

    expect(screen.getByText("Second page")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Saved.");

    fireEvent.click(screen.getByRole("button", { name: "Show warning" }));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Check this field.");
  });
});
