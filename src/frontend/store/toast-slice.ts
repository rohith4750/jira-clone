import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type ToastKind = "success" | "error" | "info";

interface ToastState {
  open: boolean;
  message: string;
  kind: ToastKind;
}

const initialState: ToastState = { open: false, message: "", kind: "success" };

const toastSlice = createSlice({
  name: "toast",
  initialState,
  reducers: {
    toastShown(_state, action: PayloadAction<{ message: string; kind: ToastKind }>) {
      return { open: true, ...action.payload };
    },
    // Keeps the message, so the text stays put during the exit animation.
    toastClosed(state) {
      state.open = false;
    },
  },
});

export const { toastShown, toastClosed } = toastSlice.actions;
export default toastSlice.reducer;
