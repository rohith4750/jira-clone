import { NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import prisma from "@/backend/prisma";
import { requireApiAuth, type SessionPayload } from "@/backend/auth";
import { getProjectRole } from "@/backend/project-access";
import { parseRepoName } from "@/shared/repos";
import { roleAtLeast } from "@/shared/roles";
import type { CommitItem, DiffFile, PullItem, PullState } from "@/shared/types/repo";

const API = "https://api.github.com";
const TIMEOUT_MS = 15_000;
const META_TTL_MS = 60_000;

export const HTML = "application/vnd.github.html+json";
/** JSON that also has each text as HTML that GitHub has made safe */
export const JSON_WITH_HTML = "application/vnd.github.full+json";

/** Its message is written for the user. Never a 401, which would mean their own session ended. */
export class GithubError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const githubToken = () => process.env.GITHUB_TOKEN?.trim() || null;
/** The account whose repositories the token may be used for */
export const githubOwner = () => process.env.GITHUB_OWNER?.trim() || null;

async function toError(res: Response): Promise<GithubError> {
  const data = (await res.json().catch(() => null)) as { message?: string; errors?: unknown[] } | null;
  const details = (data?.errors ?? []).map((e) => (typeof e === "string" ? e : (e as { message?: string })?.message)).filter(Boolean);
  const message = details.join(". ") || data?.message || "GitHub refused this.";
  if (res.status === 429 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")) {
    return new GithubError(
      githubToken() ? "GitHub is limiting requests. Try again in a few minutes." : "GitHub is limiting requests. Set GITHUB_TOKEN on the server to raise the limit.",
      429
    );
  }
  if (res.status === 401) return new GithubError("GitHub didn't accept the server's GITHUB_TOKEN. It may have expired.", 424);
  if (res.status === 403) return new GithubError(`The server's GitHub token isn't allowed to do this. ${message}`, 424);
  if (res.status === 404) return new GithubError("Not found on GitHub, or PyRepo has no access to it.", 404);
  if (res.status === 405 || res.status === 409) return new GithubError(message, 409);
  if (res.status >= 500) return new GithubError("GitHub isn't responding.", 502);
  return new GithubError(message, 400);
}

async function send(path: string, { method = "GET", body, accept = "application/vnd.github+json" }: { method?: string; body?: unknown; accept?: string } = {}) {
  const token = githubToken();
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Accept: accept,
        "User-Agent": "PySuite",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GithubError("GitHub couldn't be reached.", 502);
  }
  if (!res.ok) throw await toError(res);
  return res;
}

export async function github<T>(path: string, options?: Parameters<typeof send>[1]): Promise<T> {
  return (await send(path, options)).json() as Promise<T>;
}

export async function githubHtml(path: string): Promise<string> {
  return (await send(path, { accept: HTML })).text();
}

/** Every item of a list, up to 500 */
export async function githubAll<T>(path: string, accept?: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await github<T[]>(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`, { accept });
    items.push(...batch);
    if (batch.length < 100) break;
  }
  return items;
}

export interface RepoMeta {
  full_name: string;
  description: string | null;
  private: boolean;
  default_branch: string;
  html_url: string;
  language: string | null;
  pushed_at: string | null;
  allow_merge_commit?: boolean;
  allow_squash_merge?: boolean;
  allow_rebase_merge?: boolean;
}

const metaCache = new Map<string, { meta: RepoMeta; expiresAt: number }>();

export async function getRepoMeta(repo: string): Promise<RepoMeta> {
  const cached = metaCache.get(repo);
  if (cached && cached.expiresAt > Date.now()) return cached.meta;
  const owner = githubOwner();
  // Any project manager can type a repository name, and the token may open more than the team's own
  if (githubToken() && (!owner || repo.split("/")[0].toLowerCase() !== owner.toLowerCase())) {
    throw new GithubError(
      owner ? `PyRepo only opens repositories that belong to ${owner}.` : "Set GITHUB_OWNER on the server, next to GITHUB_TOKEN.",
      424
    );
  }
  const meta = await github<RepoMeta>(`/repos/${repo}`);
  metaCache.set(repo, { meta, expiresAt: Date.now() + META_TTL_MS });
  return meta;
}

/**
 * Whether someone gave this user access to the project's code. Everyone who joined before
 * projects had their own access list is on it, so that alone must never open private code.
 */
export async function hasCodeAccess(session: SessionPayload, projectId: string, role: UserRole): Promise<boolean> {
  if (roleAtLeast(role, "MANAGER")) return true;
  const granted = await prisma.projectMember.findFirst({
    where: { projectId, userId: session.userId, roleOverride: { not: null } },
    select: { id: true },
  });
  return Boolean(granted);
}

export const NO_CODE_ACCESS = "This code is private. Ask a project manager to give you a role under Settings → Access.";

export interface RepoContext {
  session: SessionPayload;
  project: { id: string; key: string; name: string };
  /** "owner/name" */
  repo: string;
  meta: RepoMeta;
  role: UserRole;
  canReview: boolean;
  canMerge: boolean;
}

/** Runs a handler for the repository of one project, once the user is allowed to see it. */
export async function withRepo(
  context: { params: Promise<{ key: string }> },
  handler: (ctx: RepoContext) => Promise<unknown>
): Promise<NextResponse> {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;
  try {
    const { key } = await context.params;
    const project = await prisma.project.findUnique({
      where: { key: key.toUpperCase() },
      select: { id: true, key: true, name: true, githubRepo: true },
    });
    if (!project) throw new GithubError("Project not found", 404);
    const repo = parseRepoName(project.githubRepo);
    if (!repo) throw new GithubError("This project has no repository yet.", 404);

    const role = await getProjectRole(auth.session, project.id);
    if (!role) throw new GithubError("Project not found", 404);
    const [meta, access] = await Promise.all([getRepoMeta(repo), hasCodeAccess(auth.session, project.id, role)]);
    if (meta.private && !access) throw new GithubError(NO_CODE_ACCESS, 403);

    const connected = Boolean(githubToken());
    const data = await handler({
      session: auth.session,
      project,
      repo,
      meta,
      role,
      canReview: connected && access && roleAtLeast(role, "MEMBER"),
      canMerge: connected && roleAtLeast(role, "MANAGER"),
    });
    return NextResponse.json(data);
  } catch (error) {
    return githubErrorResponse(error);
  }
}

export function githubErrorResponse(error: unknown): NextResponse {
  if (error instanceof GithubError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("PyRepo error:", error);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}

/** The user's name for text on GitHub, where it can't add formatting or mention anyone */
export const signatureName = (session: SessionPayload) => session.name.replace(/[^\p{L}\p{N} .'-]/gu, "").trim() || "Someone";

/** A file path for the API. A ".." would reach other parts of it. */
export function encodePath(path: string): string {
  const parts = path.split("/").filter(Boolean);
  if (parts.some((p) => p === "." || p === "..")) throw new GithubError("That isn't a valid path.", 400);
  return parts.map(encodeURIComponent).join("/");
}

export const readPage = (value: string | null) => Math.min(1000, Math.max(1, Math.trunc(Number(value)) || 1));

export interface RawCommit {
  sha: string;
  html_url: string;
  commit: { message: string; author: { name?: string; date?: string } | null };
  files?: RawFile[];
}
export interface RawFile {
  filename: string;
  previous_filename?: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
}
export interface RawPull {
  number: number;
  title: string;
  state: string;
  draft?: boolean;
  merged_at: string | null;
  user: { login: string } | null;
  head: { ref: string; sha: string };
  base: { ref: string };
  html_url: string;
  created_at: string;
  updated_at: string;
}

export const toCommit = (c: RawCommit): CommitItem => ({
  sha: c.sha,
  message: c.commit.message,
  author: c.commit.author?.name ?? "Unknown",
  date: c.commit.author?.date ?? null,
});

export const toDiffFile = (f: RawFile): DiffFile => ({
  path: f.filename,
  previousPath: f.previous_filename ?? null,
  status: f.status,
  additions: f.additions,
  deletions: f.deletions,
  patch: f.patch ?? null,
});

function toPullState(pr: RawPull): PullState {
  if (pr.merged_at) return "MERGED";
  if (pr.state !== "open") return "CLOSED";
  return pr.draft ? "DRAFT" : "OPEN";
}

/** What GitHub knows; `withReviewers` adds the rest */
export const toPull = (pr: RawPull): Omit<PullItem, "isMine" | "reviewers"> => ({
  number: pr.number,
  title: pr.title,
  state: toPullState(pr),
  author: pr.user?.login ?? "Unknown",
  branch: pr.head.ref,
  base: pr.base.ref,
  createdAt: pr.created_at,
  updatedAt: pr.updated_at,
});
