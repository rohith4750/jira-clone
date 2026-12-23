/** Only paths on this site, so a crafted link can't send people elsewhere after sign-in. */
export function safeNextPath(next: string | null) {
  try {
    const url = new URL(next || "/", window.location.origin);
    const path = url.pathname + url.search + url.hash;
    return url.origin === window.location.origin && !path.startsWith("//") ? path : "/";
  } catch {
    return "/";
  }
}
