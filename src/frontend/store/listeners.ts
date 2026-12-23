import { createListenerMiddleware, isRejectedWithValue } from "@reduxjs/toolkit";
import { redirectToLogin } from "@/frontend/api/base-api";
import { getErrorMessage } from "@/frontend/api/errors";
import { authApi } from "@/frontend/api/services/auth-api";
import { toastShown } from "./toast-slice";
import { uiActions, type UiState } from "./ui-slice";

const THEME_KEY = "pyticket_theme";
const SIDEBAR_KEY = "pyticket_sidebar_collapsed";

/** Saved preferences. Read after mount, so the server and first client render match. */
export function readPreferences(): Pick<UiState, "theme" | "sidebarCollapsed"> {
  try {
    return {
      theme: localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light",
      sidebarCollapsed: localStorage.getItem(SIDEBAR_KEY) === "true",
    };
  } catch {
    return { theme: "light", sidebarCollapsed: false };
  }
}

function savePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the preference then lasts for this visit only.
  }
}

type MutationMeta = { arg?: { type?: string; track?: boolean } };

/** Side effects that follow an action, kept out of reducers and components. */
export function createListeners() {
  const listeners = createListenerMiddleware<{ ui: UiState }>();

  listeners.startListening({
    actionCreator: uiActions.themeToggled,
    effect: (_action, { getState }) => savePreference(THEME_KEY, getState().ui.theme),
  });

  listeners.startListening({
    actionCreator: uiActions.sidebarToggled,
    effect: (_action, { getState }) => savePreference(SIDEBAR_KEY, String(getState().ui.sidebarCollapsed)),
  });

  // Every failed save raises a toast, so no screen can forget to. Calls made
  // with `track: false` show the error in their own form instead.
  listeners.startListening({
    matcher: isRejectedWithValue,
    effect: (action, { dispatch }) => {
      const { arg } = (action as unknown as { meta: MutationMeta }).meta;
      if (arg?.type !== "mutation" || arg.track === false) return;
      dispatch(toastShown({ message: getErrorMessage(action.payload), kind: "error" }));
    },
  });

  // The session can change in another tab. Reload, so one user never sees
  // another's data. Signing in here empties the cache first, so it won't match.
  const selectMe = authApi.endpoints.getMe.select();
  type ApiState = Parameters<typeof selectMe>[0];
  listeners.startListening({
    matcher: authApi.endpoints.getMe.matchFulfilled,
    effect: (action, { getOriginalState }) => {
      const before = selectMe(getOriginalState() as unknown as ApiState).data;
      if (before && before.user.id !== action.payload.user.id) window.location.reload();
    },
  });
  listeners.startListening({
    matcher: authApi.endpoints.getMe.matchRejected,
    effect: (action, { getOriginalState }) => {
      const wasSignedIn = selectMe(getOriginalState() as unknown as ApiState).data;
      if (wasSignedIn && action.payload?.status === 401) redirectToLogin();
    },
  });

  return listeners;
}
