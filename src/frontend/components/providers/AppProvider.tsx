"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Provider } from "react-redux";
import { setupListeners } from "@reduxjs/toolkit/query";
import { Alert, Snackbar, ThemeProvider } from "@mui/material";
import { baseApi } from "@/frontend/api/base-api";
import { ConfirmProvider } from "@/frontend/components/ui/ConfirmDialog";
import { createPycubeMuiTheme } from "@/frontend/lib/mui-theme";
import { safeNextPath } from "@/frontend/lib/next-path";
import { onSessionChange } from "@/frontend/lib/session-channel";
import { useAppDispatch, useAppSelector, useCanCreateTickets } from "@/frontend/store/hooks";
import { readPreferences } from "@/frontend/store/listeners";
import { makeStore } from "@/frontend/store/store";
import { toastClosed } from "@/frontend/store/toast-slice";
import { uiActions } from "@/frontend/store/ui-slice";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(makeStore);

  // Enables `refetchOnFocus` and `refetchOnReconnect`
  useEffect(() => setupListeners(store.dispatch), [store]);

  return (
    <Provider store={store}>
      <AppTheme>
        <ConfirmProvider>{children}</ConfirmProvider>
        <ToastHost />
      </AppTheme>
      <GlobalShortcuts />
      <SessionSync />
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

/** Follows a sign-in or sign-out made in another tab. */
function SessionSync() {
  const dispatch = useAppDispatch();

  useEffect(
    () =>
      onSessionChange((event) => {
        const { pathname, search } = window.location;
        if (event === "signed-in" && (pathname === "/login" || pathname === "/register")) {
          window.location.replace(safeNextPath(new URLSearchParams(search).get("next")));
          return;
        }
        // Checks who is signed in now; the store listeners then reload or redirect if it changed
        dispatch(baseApi.util.invalidateTags(["Me"]));
      }),
    [dispatch]
  );

  return null;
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
  const canCreate = useCanCreateTickets();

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
