import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface CreateTicketDefaults {
  projectId?: string;
  statusId?: string;
  sprintId?: string;
  type?: string;
  epicId?: string;
}

/** UI state shared across screens. Server data lives in the RTK Query cache. */
export interface UiState {
  theme: "light" | "dark";
  sidebarCollapsed: boolean;
  commandOpen: boolean;
  activeTicketKey: string | null;
  /** `null` while the create-ticket modal is closed. */
  createTicket: CreateTicketDefaults | null;
}

const initialState: UiState = {
  theme: "light",
  sidebarCollapsed: false,
  commandOpen: false,
  activeTicketKey: null,
  createTicket: null,
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    preferencesLoaded(state, action: PayloadAction<Pick<UiState, "theme" | "sidebarCollapsed">>) {
      Object.assign(state, action.payload);
    },
    themeToggled(state) {
      state.theme = state.theme === "light" ? "dark" : "light";
    },
    sidebarToggled(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    commandPaletteSet(state, action: PayloadAction<boolean>) {
      state.commandOpen = action.payload;
    },
    commandPaletteToggled(state) {
      state.commandOpen = !state.commandOpen;
    },
    ticketOpened(state, action: PayloadAction<string>) {
      state.activeTicketKey = action.payload;
    },
    ticketClosed(state) {
      state.activeTicketKey = null;
    },
    createTicketOpened(state, action: PayloadAction<CreateTicketDefaults>) {
      state.createTicket = action.payload;
    },
    createTicketClosed(state) {
      state.createTicket = null;
    },
  },
});

export const uiActions = uiSlice.actions;
export default uiSlice.reducer;
