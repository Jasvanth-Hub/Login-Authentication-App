import React, { useEffect, useRef, useState } from "react";
import { useNotification } from "../Notification/NotificationContext";
import {
  initializeGoogleIdentity,
  unregisterGoogleCredentialHandler,
} from "./googleIdentity";
import "./GoogleSignInButton.css";

const CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;
const IS_DEVELOPMENT = process.env.NODE_ENV === "development";

const GoogleSignInButton = ({ mode, onCredential, disabled = false }) => {
  const containerRef = useRef(null);
  const pendingRef = useRef(false);
  const disabledRef = useRef(disabled);
  const onCredentialRef = useRef(onCredential);
  const [pending, setPending] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const { notify } = useNotification();

  onCredentialRef.current = onCredential;
  disabledRef.current = disabled;

  useEffect(() => {
    if (!CLIENT_ID) return undefined;

    let mounted = true;
    let resizeObserver = null;
    let resizeFallback = null;
    let lastRenderedWidth = 0;

    const buttonContainer = containerRef.current;

    const credentialHandler = async (response) => {
      if (!mounted || pendingRef.current || disabledRef.current) return;

      if (
        !response ||
        typeof response.credential !== "string" ||
        !response.credential
      ) {
        notify("Google did not return a valid sign-in credential.", "error");
        return;
      }

      pendingRef.current = true;
      setPending(true);

      try {
        const result = await onCredentialRef.current(response.credential);

        if (result && !result.success && result.message) {
          notify(
            result.message,
            result.code === "VALIDATION_ERROR" ? "warning" : "error",
          );
        }
      } catch (_) {
        notify(
          "Google authentication could not be completed. Please try again.",
          "error",
        );
      } finally {
        pendingRef.current = false;
        if (mounted) setPending(false);
      }
    };

    const renderResponsiveButton = (identityApi) => {
      if (!mounted || !buttonContainer) return;

      const measuredWidth = Math.floor(
        buttonContainer.getBoundingClientRect().width,
      );

      const availableWidth = measuredWidth > 0 ? measuredWidth : 400;
      const width = Math.min(400, availableWidth);

      if (width === lastRenderedWidth) return;

      buttonContainer.replaceChildren();

      identityApi.renderButton(buttonContainer, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: mode === "signup" ? "signup_with" : "signin_with",
        shape: "rectangular",
        logo_alignment: "left",
        width,
      });

      lastRenderedWidth = width;
    };

    initializeGoogleIdentity(CLIENT_ID, credentialHandler)
      .then((identityApi) => {
        if (!mounted || !buttonContainer) return;

        const updateButton = () => renderResponsiveButton(identityApi);

        updateButton();

        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(updateButton);
          resizeObserver.observe(buttonContainer);
        } else {
          resizeFallback = updateButton;
          window.addEventListener("resize", resizeFallback);
        }
      })
      .catch(() => {
        if (mounted) setLoadError(true);
      });

    return () => {
      mounted = false;

      if (resizeObserver) {
        resizeObserver.disconnect();
      }

      if (resizeFallback) {
        window.removeEventListener("resize", resizeFallback);
      }

      unregisterGoogleCredentialHandler(credentialHandler);

      if (buttonContainer) {
        buttonContainer.replaceChildren();
      }
    };
  }, [mode, notify]);

  if (!CLIENT_ID) {
    return IS_DEVELOPMENT ? (
      <p className="googleAuthNotice" role="status">
        Google sign-in is not configured. Set REACT_APP_GOOGLE_CLIENT_ID to
        enable it.
      </p>
    ) : null;
  }

  return (
    <div className="googleAuthSection">
      {loadError ? (
        <p className="googleAuthError" role="alert">
          Google sign-in is temporarily unavailable.
        </p>
      ) : (
        <div className="googleAuthButtonWrap" aria-busy={pending}>
          <div ref={containerRef} className="googleAuthButton" />
          {(pending || disabled) && (
            <div className="googleAuthBlocker" aria-hidden="true" />
          )}
          {pending && (
            <span className="googleAuthPending" role="status">
              Signing in…
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default GoogleSignInButton;
