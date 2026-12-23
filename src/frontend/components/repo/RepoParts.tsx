"use client";

import React from "react";
import Link from "next/link";
import { MenuItem, Select } from "@mui/material";
import { ArrowRight, GitCommitHorizontal, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, Loader2 } from "lucide-react";
import { getErrorMessage } from "@/frontend/api/errors";
import { TicketText } from "@/frontend/components/repo/RepoText";
import type { CommitItem, PullState, RepoDTO } from "@/shared/types/repo";
import { cn, formatRelativeTime } from "@/shared/utils";

/** Set by the layout of one repository, for the pages inside it */
export const RepoContext = React.createContext<RepoDTO | null>(null);

export function useRepo(): RepoDTO {
  const repo = React.useContext(RepoContext);
  if (!repo) throw new Error("useRepo needs the repository layout around it");
  return repo;
}

/** Shown until there is data: loading, or why it failed */
export function RepoStatus({ error }: { error?: unknown }) {
  return (
    <div className="flex justify-center px-6 py-16 text-center text-sm text-ink-muted">
      {error ? <p role="alert" className="max-w-md">{getErrorMessage(error, "GitHub isn't responding. Try again in a moment.")}</p> : <Loader2 size={22} className="animate-spin text-brand-600" />}
    </div>
  );
}

export function BranchSelect({ value, onChange, label = "Branch" }: { value: string; label?: string; onChange: (branch: string) => void }) {
  const { branches } = useRepo();
  const known = branches.map((b) => b.name);
  // The value can also be a commit, or a branch that is gone
  const names = known.includes(value) ? known : [value, ...known];
  return (
    <Select size="small" className="min-w-[180px] max-w-[240px]" inputProps={{ "aria-label": label }} value={value} onChange={(e) => onChange(e.target.value)}>
      {names.map((name) => (
        <MenuItem key={name} value={name}>
          <span title={name} className="truncate font-mono text-xs">{name}</span>
        </MenuItem>
      ))}
    </Select>
  );
}

export function CommitRow({ commit, projectKey }: { commit: CommitItem; projectKey: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
      <GitCommitHorizontal size={15} className="shrink-0 text-ink-muted" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-ink"><TicketText>{commit.message.split("\n")[0]}</TicketText></p>
        <p className="text-xs text-ink-muted">
          {commit.author}
          {commit.date && ` · ${formatRelativeTime(commit.date)}`}
        </p>
      </div>
      <Link href={`/repos/${projectKey}/commits/${commit.sha}`} className="shrink-0 font-mono text-xs font-semibold text-[#1a6fbe] hover:underline dark:text-[#6face0]">
        {commit.sha.slice(0, 7)}
      </Link>
    </div>
  );
}

export function Pager({ page, hasMore, onChange }: { page: number; hasMore: boolean; onChange: (page: number) => void }) {
  if (page === 1 && !hasMore) return null;
  return (
    <div className="flex items-center justify-center gap-3 text-xs text-ink-muted">
      <button type="button" className="btn-secondary text-xs" disabled={page === 1} onClick={() => onChange(page - 1)}>Newer</button>
      Page {page}
      <button type="button" className="btn-secondary text-xs" disabled={!hasMore} onClick={() => onChange(page + 1)}>Older</button>
    </div>
  );
}

const STATES: Record<PullState, { label: string; tone: string; icon: typeof GitMerge }> = {
  OPEN: { label: "Open", tone: "tone-green", icon: GitPullRequest },
  DRAFT: { label: "Draft", tone: "tone-gray", icon: GitPullRequestDraft },
  MERGED: { label: "Merged", tone: "tone-violet", icon: GitMerge },
  CLOSED: { label: "Closed", tone: "tone-red", icon: GitPullRequestClosed },
};

export function PullStateBadge({ state }: { state: PullState }) {
  const { label, tone, icon: Icon } = STATES[state];
  return <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold", tone)}><Icon size={14} /> {label}</span>;
}

/** The state as an icon, for lists */
export function PullStateIcon({ state }: { state: PullState }) {
  const { label, tone, icon: Icon } = STATES[state];
  return <span role="img" aria-label={label} title={label} className={cn("icon-tile h-10 w-10", tone)}><Icon size={18} /></span>;
}

export function BranchFlow({ from, to }: { from: string; to: string }) {
  const chip = "min-w-0 truncate rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink-secondary";
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
      <span className={chip} title={from}>{from}</span>
      <ArrowRight size={13} aria-label="into" className="shrink-0 text-ink-muted" />
      <span className={chip} title={to}>{to}</span>
    </span>
  );
}

export function DiffStat({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className="inline-flex gap-1.5 font-mono text-xs font-semibold">
      <span className="text-emerald-700 dark:text-emerald-300">+{additions}</span>
      <span className="text-red-700 dark:text-red-300">-{deletions}</span>
    </span>
  );
}
