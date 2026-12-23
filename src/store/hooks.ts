import { useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useGetMeQuery } from "@/api/services/auth-api";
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
      };
    },
  });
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
