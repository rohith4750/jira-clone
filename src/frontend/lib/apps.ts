/** The apps of PySuite. They share one login, the same people and the same projects. */
export const APPS = [
  { name: "PyTicket", href: "/", description: "Tickets, boards and sprints" },
  { name: "PyDocs", href: "/docs", description: "Documents and team knowledge" },
  { name: "PyRepo", href: "/repos", description: "Code and pull requests" },
] as const;

export type AppName = (typeof APPS)[number]["name"];

/** Which app a page belongs to */
export function appOf(pathname: string): AppName {
  if (/^\/docs(\/|$)/.test(pathname) || /^\/projects\/[^/]+\/pages(\/|$)/.test(pathname)) return "PyDocs";
  if (/^\/repos(\/|$)/.test(pathname)) return "PyRepo";
  return "PyTicket";
}
