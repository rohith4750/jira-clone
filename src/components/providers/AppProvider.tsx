"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Provider } from "react-redux";
import { setupListeners } from "@reduxjs/toolkit/query";
import { Alert, Snackbar, ThemeProvider } from "@mui/material";
import { createPycubeMuiTheme } from "@/lib/mui-theme";
import { useAppDispatch, useAppSelector, useCurrentUser } from "@/store/hooks";
import { readPreferences } from "@/store/listeners";
import { makeStore } from "@/store/store";
import { toastClosed } from "@/store/toast-slice";
import { uiActions } from "@/store/ui-slice";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(makeStore);

  // Enables `refetchOnFocus` and `refetchOnReconnect`
  useEffect(() => setupListeners(store.dispatch), [store]);

  return (
    <Provider store={store}>
      <AppTheme>
        {children}
        <ToastHost />
      </AppTheme>
      <GlobalShortcuts />
    </Provider>
  );
}

function AppTheme({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((s) => s.ui.theme);
  const muiTheme = useMemo(() => createPycubeMuiTheme(theme), [theme]);

  useEffect(() => {
    dispatch(uiActions.preferencesLoaded(readPreferences()));
  }, [dispatch]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return <ThemeProvider theme={muiTheme}>{children}</ThemeProvider>;
}

/** Material UI Snackbar + Alert toast */
function ToastHost() {
  const dispatch = useAppDispatch();
  const toast = useAppSelector((s) => s.toast);
  const close = () => dispatch(toastClosed());

  return (
    <Snackbar
      open={toast.open}
      autoHideDuration={3600}
      onClose={close}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
    >
      <Alert
        onClose={close}
        severity={toast.kind}
        variant="filled"
        elevation={6}
        sx={{ width: "100%", fontWeight: 500, borderRadius: "10px" }}
      >
        {toast.message}
      </Alert>
    </Snackbar>
  );
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable));
}

/** Ctrl/Cmd+K opens the command palette; C opens the create-ticket modal. */
function GlobalShortcuts() {
  const dispatch = useAppDispatch();
  const { user } = useCurrentUser();
  const canCreate = Boolean(user && user.role !== "VIEWER");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Browser autofill fires keydown events that have no `key`
      const key = e.key?.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === "k") {
        e.preventDefault();
        dispatch(uiActions.commandPaletteToggled());
      } else if (key === "c" && canCreate && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target)) {
        e.preventDefault();
        dispatch(uiActions.createTicketOpened({}));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch, canCreate]);

  return null;
}
