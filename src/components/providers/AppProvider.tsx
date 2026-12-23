"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Alert, Snackbar, ThemeProvider } from "@mui/material";
import { createPycubeMuiTheme } from "@/lib/mui-theme";
import type { SafeUser } from "@/types";

type ToastKind = "success" | "error" | "info";
interface ToastState {
  open: boolean;
  message: string;
  kind: ToastKind;
}

interface AppContextValue {
  user: SafeUser | null;
  setUser: (u: SafeUser | null) => void;
  unreadCount: number;
  setUnreadCount: (n: number) => void;
  refreshMe: () => Promise<void>;
  theme: "light" | "dark";
  toggleTheme: () => void;
  toast: (message: string, kind?: ToastKind) => void;
  activeTicketKey: string | null;
  openTicket: (key: string) => void;
  closeTicket: () => void;
  ticketRefreshToken: number;
  triggerTicketRefresh: () => void;
  createModalOpen: boolean;
  createModalDefaults: { projectId?: string; statusId?: string; sprintId?: string; type?: string; epicId?: string };
  openCreateTicket: (defaults?: { projectId?: string; statusId?: string; sprintId?: string; type?: string; epicId?: string }) => void;
  closeCreateTicket: () => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [toastState, setToastState] = useState<ToastState>({
    open: false,
    message: "",
    kind: "success",
  });
  const [activeTicketKey, setActiveTicketKey] = useState<string | null>(null);
  const [ticketRefreshToken, setTicketRefreshToken] = useState(0);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalDefaults, setCreateModalDefaults] = useState<{
    projectId?: string;
    statusId?: string;
    sprintId?: string;
    type?: string;
    epicId?: string;
  }>({});
  const [commandOpen, setCommandOpen] = useState(false);

  const muiTheme = useMemo(() => createPycubeMuiTheme(theme), [theme]);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("pyticket_theme") : null;
    if (saved === "dark") {
      setTheme("dark");
      document.documentElement.classList.add("dark");
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      if (next === "dark") document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
      localStorage.setItem("pyticket_theme", next);
      return next;
    });
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(
          data.user
            ? {
                id: data.user.userId,
                email: data.user.email,
                name: data.user.name,
                role: data.user.role,
                title: data.user.title,
                department: "Pycube",
                avatarColor: data.user.avatarColor,
                isActive: true,
              }
            : null
        );
        setUnreadCount(data.unreadCount ?? 0);
      } else {
        setUser(null);
        setUnreadCount(0);
      }
    } catch {
      setUser(null);
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      const isTyping =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target as HTMLElement)?.isContentEditable;
      if (
        !isTyping &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === "c" &&
        user &&
        user.role !== "VIEWER"
      ) {
        e.preventDefault();
        setCreateModalDefaults({});
        setCreateModalOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const toast = useCallback((message: string, kind: ToastKind = "success") => {
    setToastState({ open: true, message, kind });
  }, []);

  const openTicket = useCallback((key: string) => setActiveTicketKey(key), []);
  const closeTicket = useCallback(() => setActiveTicketKey(null), []);
  const triggerTicketRefresh = useCallback(() => setTicketRefreshToken((n) => n + 1), []);
  const openCreateTicket = useCallback(
    (defaults: { projectId?: string; statusId?: string; sprintId?: string; type?: string; epicId?: string } = {}) => {
      setCreateModalDefaults(defaults);
      setCreateModalOpen(true);
    },
    []
  );
  const closeCreateTicket = useCallback(() => setCreateModalOpen(false), []);

  const contextValue = useMemo(
    () => ({
      user,
      setUser,
      unreadCount,
      setUnreadCount,
      refreshMe,
      theme,
      toggleTheme,
      toast,
      activeTicketKey,
      openTicket,
      closeTicket,
      ticketRefreshToken,
      triggerTicketRefresh,
      createModalOpen,
      createModalDefaults,
      openCreateTicket,
      closeCreateTicket,
      commandOpen,
      setCommandOpen,
    }),
    [
      user,
      unreadCount,
      refreshMe,
      theme,
      toggleTheme,
      toast,
      activeTicketKey,
      openTicket,
      closeTicket,
      ticketRefreshToken,
      triggerTicketRefresh,
      createModalOpen,
      createModalDefaults,
      openCreateTicket,
      closeCreateTicket,
      commandOpen,
    ]
  );

  return (
    <ThemeProvider theme={muiTheme}>
      <AppContext.Provider value={contextValue}>
        {children}

        {/* Material UI Snackbar + Alert Toast */}
        <Snackbar
          open={toastState.open}
          autoHideDuration={3600}
          onClose={() => setToastState((prev) => ({ ...prev, open: false }))}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Alert
            onClose={() => setToastState((prev) => ({ ...prev, open: false }))}
            severity={toastState.kind}
            variant="filled"
            elevation={6}
            sx={{ width: "100%", fontWeight: 500, borderRadius: "10px" }}
          >
            {toastState.message}
          </Alert>
        </Snackbar>
      </AppContext.Provider>
    </ThemeProvider>
  );
}
