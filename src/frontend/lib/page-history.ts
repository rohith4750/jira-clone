/** The pages a user visited in this tab, for the Back button. Pages are paths with their query. */
export interface PageHistory {
  userId: string;
  /** The way here, with the current page last */
  trail: string[];
  /** Every page once, the latest first */
  recent: string[];
}

const KEY = "pyticket-page-history";
const MAX_TRAIL = 50;
const MAX_RECENT = 9;

const pathOf = (page: string) => page.split("?")[0];
/** Its query is a form that is being filled in, not another page */
const isForm = (page: string) => pathOf(page).endsWith("/pulls/new");

export function visit(history: PageHistory, page: string): PageHistory {
  const { trail, recent } = history;
  const current = trail[trail.length - 1];
  if (page === current) return history;
  const isSameForm = current !== undefined && isForm(page) && pathOf(page) === pathOf(current);
  const nextTrail =
    page === trail[trail.length - 2]
      ? trail.slice(0, -1) // Went back
      : [...(isSameForm ? trail.slice(0, -1) : trail), page].slice(-MAX_TRAIL);
  return {
    ...history,
    trail: nextTrail,
    recent: [page, ...recent.filter((p) => p !== page && !(isSameForm && p === current))].slice(0, MAX_RECENT),
  };
}

let latest: PageHistory | null = null;

/** One tab can be used by several people after each other, and they mustn't see each other's pages. */
export function loadHistory(userId: string): PageHistory {
  if (latest?.userId === userId) return latest;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as PageHistory | null;
    if (saved?.userId === userId && Array.isArray(saved.trail) && Array.isArray(saved.recent)) return saved;
  } catch {
    // Unreadable or blocked storage: start again
  }
  return { userId, trail: [], recent: [] };
}

export function saveHistory(history: PageHistory) {
  latest = history;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(history));
  } catch {
    // Without storage it lasts until the page is reloaded
  }
}

/** Where Back leads from a page that was opened directly: the list it belongs to. Null on the Overview. */
export function parentOf(page: string): string | null {
  const path = pathOf(page);
  if (path === "/") return null;
  const [section, key, view, item] = path.split("/").filter(Boolean);
  if (section === "projects" && key) return item ? `/projects/${key}/${view}` : "/projects";
  if (section === "repos" && key) return item ? `/repos/${key}/${view}` : view || page.includes("?") ? `/repos/${key}` : "/repos";
  return "/";
}

const SECTIONS: Record<string, string> = {
  dashboard: "Overview",
  projects: "Projects",
  search: "Search",
  reports: "Reports",
  notifications: "Inbox",
  users: "Users & Roles",
  docs: "All docs",
  repos: "Repositories",
};
const VIEWS: Record<string, string> = {
  board: "Board",
  backlog: "Backlog & Sprints",
  list: "List",
  timeline: "Timeline",
  calendar: "Calendar",
  pages: "Docs",
  epics: "Epics & Tree",
  releases: "Releases",
  forms: "Intake Forms",
  settings: "Settings",
  commits: "Commits",
  branches: "Branches",
  pulls: "Pull requests",
};

/** A short name, such as "Board · PYT" */
export function labelOf(page: string): string {
  const [path, query] = page.split("?");
  const [section, key, view, item] = path.split("/").filter(Boolean).map(decodeURIComponent);
  if (!section) return "Overview";
  if (section === "tickets" && key) return `Ticket ${key}`;
  if (!key) return SECTIONS[section] ?? section;

  let name = VIEWS[view] ?? "Project";
  if (view === "pulls" && item) name = item === "new" ? "New pull request" : `Pull request #${item}`;
  else if (view === "commits" && item) name = `Commit ${item.slice(0, 7)}`;
  else if (view === "pages" && item) name = "Doc";
  else if (section === "repos" && !view) name = new URLSearchParams(query).get("path")?.split("/").pop() || "Files";
  return `${name} · ${key.toUpperCase()}`;
}
