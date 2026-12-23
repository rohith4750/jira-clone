import { combineSlices, configureStore, type UnknownAction } from "@reduxjs/toolkit";
import { baseApi } from "@/frontend/api/base-api";
import { createListeners } from "./listeners";
import toastReducer from "./toast-slice";
import uiReducer from "./ui-slice";

const rootReducer = combineSlices({ ui: uiReducer, toast: toastReducer }, baseApi);

export type RootState = ReturnType<typeof rootReducer>;

/** Hides mutation arguments from DevTools: some of them are passwords. */
const actionSanitizer = <A extends UnknownAction>(action: A): A => {
  const meta = action.meta as { arg?: { type?: string } } | undefined;
  if (meta?.arg?.type !== "mutation") return action;
  return { ...action, meta: { ...meta, arg: { ...meta.arg, originalArgs: "[hidden]" } } };
};

/** One store per app instance, never a module singleton: the server renders many users. */
export const makeStore = () =>
  configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault().prepend(createListeners().middleware).concat(baseApi.middleware),
    devTools: process.env.NODE_ENV !== "production" && { actionSanitizer },
  });

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];
