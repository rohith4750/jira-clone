/** The apps of PySuite. They share one login, the same people and the same projects. */
export const APPS = [
  { name: "PyTicket", label: "Tickets", href: "/", description: "Tickets, boards and sprints" },
  { name: "PyDocs", label: "Docs", href: "/docs", description: "Documents and team knowledge" },
  // PyRepo is switched off. To bring it back, uncomment every place with this note.
  // { name: "PyRepo", label: "Repos", href: "/repos", description: "Code and pull requests" },
] as const;

export type AppName = "PyTicket" | "PyDocs" | "PyRepo";

/** Which app a page belongs to */
export function appOf(pathname: string): AppName {
  if (/^\/docs(\/|$)/.test(pathname) || /^\/projects\/[^/]+\/pages(\/|$)/.test(pathname)) return "PyDocs";
  if (/^\/repos(\/|$)/.test(pathname)) return "PyRepo";
  return "PyTicket";
}
