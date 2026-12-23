import { useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { skipToken } from "@reduxjs/toolkit/query";
import { useGetMeQuery } from "@/frontend/api/services/auth-api";
import { useGetProjectsQuery } from "@/frontend/api/services/projects-api";
import { roleAtLeast } from "@/shared/roles";
import type { AppDispatch, RootState } from "./store";
import { toastShown, type ToastKind } from "./toast-slice";
import { uiActions, type CreateTicketDefaults } from "./ui-slice";

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

/** The signed-in user, or `null` before it loads and after the session ends. */
export function useCurrentUser() {
  return useGetMeQuery(undefined, {
    selectFromResult: ({ data, error }) => {
      const signedOut = error && "status" in error && error.status === 401;
      return {
        user: (!signedOut && data?.user) || null,
        unreadCount: (!signedOut && data?.unreadCount) || 0,
        /** The session ended, or the first load failed: there is no user to show the app to. */
        noSession: Boolean(signedOut || (error && !data)),
      };
    },
  });
}

/** Whether the user can create tickets in at least one project. */
export function useCanCreateTickets(): boolean {
  const { user } = useCurrentUser();
  const { data: projects = [] } = useGetProjectsQuery(user ? { compact: true } : skipToken);
  return Boolean(user) && projects.some((p) => roleAtLeast(p.myRole, "MEMBER"));
}

/** Shared UI actions. The object is stable and reads no state, so using it never re-renders. */
export function useAppActions() {
  const dispatch = useAppDispatch();
  return useMemo(
    () => ({
      toast: (message: string, kind: ToastKind = "success") => {
        dispatch(toastShown({ message, kind }));
      },
      openTicket: (key: string) => {
        dispatch(uiActions.ticketOpened(key));
      },
      closeTicket: () => {
        dispatch(uiActions.ticketClosed());
      },
      openCreateTicket: (defaults: CreateTicketDefaults = {}) => {
        dispatch(uiActions.createTicketOpened(defaults));
      },
      closeCreateTicket: () => {
        dispatch(uiActions.createTicketClosed());
      },
      setCommandOpen: (open: boolean) => {
        dispatch(uiActions.commandPaletteSet(open));
      },
    }),
    [dispatch]
  );
}
