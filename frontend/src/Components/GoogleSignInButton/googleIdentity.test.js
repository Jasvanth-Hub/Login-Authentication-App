import {
  disableGoogleAutoSelect,
  initializeGoogleIdentity,
  loadGoogleIdentity,
  resetGoogleIdentityForTests,
} from "./googleIdentity";

describe("Google Identity Services loader", () => {
  beforeEach(() => {
    resetGoogleIdentityForTests();
  });

  afterEach(() => {
    resetGoogleIdentityForTests();
  });

  test("loads the official SDK once for concurrent requests", async () => {
    const first = loadGoogleIdentity();
    const second = loadGoogleIdentity();
    const scripts = document.querySelectorAll('script[src="https://accounts.google.com/gsi/client"]');

    expect(first).toBe(second);
    expect(scripts).toHaveLength(1);
    window.google = { accounts: { id: { initialize: jest.fn() } } };
    scripts[0].dispatchEvent(new Event("load"));
    await expect(first).resolves.toBe(window.google.accounts.id);
  });

  test("reports SDK load failure without exposing script details", async () => {
    const loaded = loadGoogleIdentity();
    document.getElementById("google-identity-services-sdk").dispatchEvent(new Event("error"));
    await expect(loaded).rejects.toThrow("Google Identity Services could not be loaded.");
    expect(document.getElementById("google-identity-services-sdk")).toBeNull();
  });

  test("initializes GIS once and routes the latest mounted callback", async () => {
    const initialize = jest.fn();
    window.google = { accounts: { id: { initialize } } };
    const firstHandler = jest.fn();
    const secondHandler = jest.fn();

    await initializeGoogleIdentity("public-client-id", firstHandler);
    await initializeGoogleIdentity("public-client-id", secondHandler);

    expect(initialize).toHaveBeenCalledTimes(1);
    expect(initialize).toHaveBeenCalledWith(expect.objectContaining({
      client_id: "public-client-id",
      ux_mode: "popup",
      callback: expect.any(Function),
    }));
    initialize.mock.calls[0][0].callback({ credential: "opaque-test-credential" });
    expect(firstHandler).not.toHaveBeenCalled();
    expect(secondHandler).toHaveBeenCalledWith({ credential: "opaque-test-credential" });
  });

  test("attempts auto-select cleanup without letting SDK errors interrupt logout", () => {
    const disableAutoSelect = jest.fn(() => { throw new Error("SDK detail"); });
    window.google = { accounts: { id: { disableAutoSelect } } };
    expect(() => disableGoogleAutoSelect()).not.toThrow();
    expect(disableAutoSelect).toHaveBeenCalledTimes(1);
  });
});
