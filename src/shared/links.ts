/** Web, email, phone and in-app links. Keeps out javascript: and the like. */
export function isSafeLink(href: unknown): boolean {
  return typeof href === "string" && /^(https?:\/\/|mailto:|tel:|\/(?![/\\])|#)/i.test(href.trim());
}
