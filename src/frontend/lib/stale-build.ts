const RELOADED_AT_KEY = "pyticket_stale_build_reload";
const RETRY_AFTER_MS = 5 * 60_000;

/** True when a page's script or style file failed to load, usually because a deploy replaced it. */
export function isStaleBuildError(error: unknown): boolean {
  const { name, code, message } = (error ?? {}) as { name?: string; code?: string; message?: string };
  return (
    name === "ChunkLoadError" ||
    code === "CSS_CHUNK_LOAD_FAILED" ||
    /Loading (CSS )?chunk .+ failed|Failed to load chunk/i.test(message ?? "")
  );
}

/** Reloads to pick up the new build. Returns false if that was just tried, so it can never loop. */
export function reloadForNewBuild(): boolean {
  if (!navigator.onLine) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT_KEY));
    if (Date.now() - last < RETRY_AFTER_MS) return false;
    sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
  } catch {
    return false; // Without storage we can't tell whether we already reloaded
  }
  window.location.reload();
  return true;
}
