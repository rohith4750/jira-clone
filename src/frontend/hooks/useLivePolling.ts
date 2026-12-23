import { useAppSelector } from "@/frontend/store/hooks";
import type { RootState } from "@/frontend/store/store";

const LIVE_POLL_MS = 30_000;

const selectIsSaving = ({ api }: RootState) =>
  Object.values(api.mutations).some((mutation) => mutation?.status === "pending");

/**
 * Query options for screens that should show teammates' changes. Polling stops
 * in a hidden tab, and during a save so an older reply can't undo it on screen.
 */
export function useLivePolling() {
  const saving = useAppSelector(selectIsSaving);
  return { pollingInterval: saving ? 0 : LIVE_POLL_MS, skipPollingIfUnfocused: true };
}
