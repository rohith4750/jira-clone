import { useMemo } from "react";
import { baseApi } from "@/frontend/api/base-api";
import { authApi } from "@/frontend/api/services/auth-api";
import { workspaceApi } from "@/frontend/api/services/workspace-api";
import { announceSession } from "@/frontend/lib/session-channel";
import { useAppDispatch } from "@/frontend/store/hooks";

type Args<T extends (...args: never[]) => unknown> = Parameters<T>[0];

/**
 * Calls that carry a password. `track: false` keeps their arguments out of the
 * store and turns off the automatic error toast, so each form shows its own
 * error. All of them reject with the API error.
 */
export function useAuthActions() {
  const dispatch = useAppDispatch();
  return useMemo(() => {
    /** Drops the previous user's cached data, then loads the new session. */
    const startSession = async () => {
      dispatch(baseApi.util.resetApiState());
      await dispatch(authApi.endpoints.getMe.initiate(undefined, { subscribe: false, forceRefetch: true }));
      announceSession("signed-in");
    };
    return {
      login: async (arg: Args<typeof authApi.endpoints.login.initiate>) => {
        const result = await dispatch(authApi.endpoints.login.initiate(arg, { track: false })).unwrap();
        await startSession();
        return result;
      },
      register: async (arg: Args<typeof authApi.endpoints.register.initiate>) => {
        const result = await dispatch(authApi.endpoints.register.initiate(arg, { track: false })).unwrap();
        await startSession();
        return result;
      },
      forgotPassword: (arg: Args<typeof authApi.endpoints.forgotPassword.initiate>) =>
        dispatch(authApi.endpoints.forgotPassword.initiate(arg, { track: false })).unwrap(),
      resetPassword: (arg: Args<typeof authApi.endpoints.resetPassword.initiate>) =>
        dispatch(authApi.endpoints.resetPassword.initiate(arg, { track: false })).unwrap(),
      createUser: (arg: Args<typeof workspaceApi.endpoints.createUser.initiate>) =>
        dispatch(workspaceApi.endpoints.createUser.initiate(arg, { track: false })).unwrap(),
    };
  }, [dispatch]);
}
