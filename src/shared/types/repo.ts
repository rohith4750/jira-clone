import type { ReviewStatus, UserRole } from "@prisma/client";

export interface RepoListItem {
  projectKey: string;
  projectName: string;
  projectColor: string;
  name: string;
  description: string;
  isPrivate: boolean;
  language: string | null;
  pushedAt: string | null;
  /** Why the repository can't be opened, if it can't */
  problem: string | null;
}

/** GET /api/repos */
export interface RepoListDTO {
  /** The GitHub account that new repositories go to. Null when PyRepo isn't connected. */
  owner: string | null;
  repos: RepoListItem[];
  /** Projects without a repository that the user may give one */
  available: Array<{ key: string; name: string }>;
}

/** GET /api/repos/[key] */
export interface RepoDTO {
  projectKey: string;
  projectName: string;
  name: string;
  description: string;
  isPrivate: boolean;
  defaultBranch: string;
  url: string;
  branches: Array<{ name: string; sha: string; isProtected: boolean }>;
  mergeMethods: MergeMethod[];
  myRole: UserRole;
  canReview: boolean;
  canMerge: boolean;
}

/** MERGED: the main branch already has everything in it */
export type BranchState = "IN_REVIEW" | "IN_PROGRESS" | "MERGED";

export interface BranchDetails {
  name: string;
  state: BranchState;
  /** Commits that aren't in the main branch. Null when GitHub couldn't compare them. */
  ahead: number | null;
  /** Commits of the main branch that it lacks */
  behind: number | null;
  lastCommit: { message: string; author: string; date: string } | null;
  /** The open pull request, or the one that merged it */
  pull: { number: number; title: string; state: PullState } | null;
}

/** GET /api/repos/[key]/branches */
export interface BranchesDTO {
  /** Empty when PyRepo isn't connected to GitHub */
  branches: BranchDetails[];
}

export type MergeMethod = "merge" | "squash" | "rebase";

export interface CommitItem {
  sha: string;
  message: string;
  author: string;
  date: string | null;
}

export interface RepoEntry {
  name: string;
  path: string;
  type: "dir" | "file" | "other";
  size: number;
}

/** GET /api/repos/[key]/contents */
export type RepoContents =
  | { kind: "dir"; entries: RepoEntry[]; readme: { name: string; html: string } | null; lastCommit: CommitItem | null }
  | {
      kind: "file";
      name: string;
      path: string;
      size: number;
      url: string;
      /** Null when it isn't text, or is too large to show */
      text: string | null;
      /** Markdown as GitHub shows it */
      html: string | null;
      /** A picture, as a data address */
      image: string | null;
    };

export interface DiffFile {
  path: string;
  previousPath: string | null;
  status: string;
  additions: number;
  deletions: number;
  /** Null for binary and very large files */
  patch: string | null;
}

/** GET /api/repos/[key]/commits/[sha] */
export interface CommitDTO extends CommitItem {
  url: string;
  files: DiffFile[];
}

export interface RepoPerson {
  id: string;
  name: string;
  avatarColor: string;
}

export interface PullReviewer {
  user: RepoPerson;
  status: ReviewStatus;
  /** The code changed after their answer */
  isOutdated: boolean;
}

/** GET /api/repos/[key]/compare */
export interface CompareDTO {
  totalCommits: number;
  /** At most 250 */
  commits: CommitItem[];
  /** At most 300 */
  files: DiffFile[];
  /** The open pull request between these branches, if there is one */
  openPull: number | null;
}

export type PullState = "OPEN" | "DRAFT" | "MERGED" | "CLOSED";

export interface PullItem {
  number: number;
  title: string;
  state: PullState;
  author: string;
  branch: string;
  base: string;
  createdAt: string;
  updatedAt: string;
  /** The user opened it in PyRepo */
  isMine: boolean;
  reviewers: PullReviewer[];
}

export interface PullActivity {
  id: string;
  author: string;
  date: string;
  kind: "COMMENTED" | "APPROVED" | "CHANGES_REQUESTED" | "DISMISSED";
  html: string;
}

export interface LineComment {
  id: string;
  author: string;
  date: string;
  html: string;
  path: string;
  /** Null when later commits changed that line */
  line: number | null;
  side: "LEFT" | "RIGHT";
}

/** GET /api/repos/[key]/pulls/[number] */
export interface PullDTO extends PullItem {
  html: string;
  url: string;
  headSha: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  /** Null while GitHub is still working it out */
  mergeable: boolean | null;
  /** GitHub's branch rules, such as required checks, don't allow it yet */
  blocked: boolean;
  files: DiffFile[];
  activity: PullActivity[];
  lineComments: LineComment[];
}

export type PullAction =
  | { action: "comment"; body: string }
  | { action: "line-comment"; body: string; path: string; line: number; side: "LEFT" | "RIGHT"; sha: string }
  | { action: "approve"; sha: string }
  | { action: "request-changes"; sha: string }
  | { action: "set-reviewers"; userIds: string[] }
  | { action: "merge"; sha: string; method: MergeMethod };

/** What a merge did to the tickets named in the pull request */
export interface TicketMove {
  key: string;
  movedTo: string | null;
  /** Why it stayed where it was */
  reason: string | null;
}
