/** "owner/name" from what someone typed or pasted, such as a GitHub address. Null if it isn't a repository. */
export function parseRepoName(input: string | null | undefined): string | null {
  const text = (input ?? "").trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/(\.git)?\/?$/, "");
  const [owner, name, ...rest] = text.split("/");
  if (rest.length > 0 || !/^[a-z\d][a-z\d-]*$/i.test(owner) || !/^[\w.-]+$/.test(name ?? "") || /^\.+$/.test(name)) return null;
  return `${owner}/${name}`;
}

const TICKET_KEYS = /\b[A-Z][A-Z0-9]{1,7}-\d+\b/g;

export const findTicketKeys = (text: string): string[] => Array.from(new Set(text.match(TICKET_KEYS) ?? []));

/** Branch names are often lower case, such as feature/pyt-12-login. */
export const pullRequestKeys = (pr: { title: string; branch: string }): string[] =>
  Array.from(new Set([...findTicketKeys(pr.title), ...findTicketKeys(pr.branch.replace(/_/g, "/").toUpperCase())]));

/** "feature/pyt-12-login-page" becomes "PYT-12 login page" */
export function titleFromBranch(branch: string): string {
  const name = branch.split("/").pop() ?? "";
  const [, key, rest] = /^([a-z][a-z0-9]{1,7}-\d+)(?:[-_](.*))?$/i.exec(name) ?? [];
  if (key) return `${key.toUpperCase()} ${(rest ?? "").replace(/[-_]+/g, " ")}`.trim();
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Git's own rules for branch names */
export const isBranchName = (name: string): boolean =>
  !/[\s~^:?*[\\\x00-\x1f\x7f]|\.\.|@\{|^[-@]$|^-|\.$/.test(name) &&
  name.split("/").every((part) => part !== "" && !part.startsWith(".") && !part.endsWith(".lock"));
