import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Alert, Snackbar, useMediaQuery } from "@mui/material";

const NotificationContext = createContext(null);

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotification must be used within NotificationProvider.");
  }
  return context;
};

export const NotificationProvider = ({ children }) => {
  const [notification, setNotification] = useState({
    id: 0,
    open: false,
    message: "",
    severity: "info",
  });
  const isMobile = useMediaQuery("(max-width:600px)");

  const notify = useCallback((message, severity = "error") => {
    if (!message) return;
    const allowedSeverities = ["success", "error", "warning"];
    setNotification((current) => ({
      id: current.id + 1,
      open: true,
      message: String(message),
      severity: allowedSeverities.includes(severity) ? severity : "error",
    }));
  }, []);

  const closeNotification = useCallback((_event, reason) => {
    if (reason === "clickaway") return;
    setNotification((current) => ({ ...current, open: false }));
  }, []);

  const contextValue = useMemo(() => ({ notify }), [notify]);

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
      {notification.open && (
        <Snackbar
          key={notification.id}
          open
          autoHideDuration={4000}
          onClose={closeNotification}
          TransitionProps={{ timeout: 0 }}
          anchorOrigin={{ vertical: "top", horizontal: isMobile ? "center" : "right" }}
          sx={{
            width: isMobile ? "calc(100% - 32px)" : "auto",
            maxWidth: "min(560px, calc(100vw - 32px))",
            minWidth: 0,
            top: { xs: "12px !important", sm: "20px !important" },
          }}
        >
        <Alert
          onClose={closeNotification}
          severity={notification.severity}
          variant="filled"
          role="alert"
          sx={{
            width: "100%",
            minWidth: 0,
            boxSizing: "border-box",
            overflowWrap: "anywhere",
          }}
        >
          {notification.message}
        </Alert>
        </Snackbar>
      )}
    </NotificationContext.Provider>
  );
};
