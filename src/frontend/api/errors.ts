const GENERIC_ERROR = "Something went wrong. Check your connection and try again.";

/**
 * Text to show for a failed request. The server's own message is used only for
 * a 4xx, which answers the user's input; anything else gets the fallback.
 */
export function getErrorMessage(error: unknown, fallback = GENERIC_ERROR): string {
  const { status, data } = (error ?? {}) as { status?: unknown; data?: { error?: unknown } };
  const isClientError = typeof status === "number" && status >= 400 && status < 500;
  return isClientError && typeof data?.error === "string" && data.error ? data.error : fallback;
}

export function isNotFound(error: unknown): boolean {
  return (error as { status?: unknown } | undefined)?.status === 404;
}
