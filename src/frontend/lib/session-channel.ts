type SessionEvent = "signed-in" | "signed-out";

// One channel per tab: a channel doesn't receive its own messages, so the tab
// that signs in or out never reacts to itself.
let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  channel ??= new BroadcastChannel("pyticket_session");
  return channel;
}

/** Tells the other open tabs that someone signed in or out in this one. */
export function announceSession(event: SessionEvent) {
  getChannel()?.postMessage(event);
}

/** Runs `handler` when another tab signs in or out. Returns the unsubscribe function. */
export function onSessionChange(handler: (event: SessionEvent) => void): () => void {
  const source = getChannel();
  if (!source) return () => undefined;
  const listener = (e: MessageEvent<SessionEvent>) => handler(e.data);
  source.addEventListener("message", listener);
  return () => source.removeEventListener("message", listener);
}
