"use client";

import React from "react";
import Link from "next/link";
import { GitCommitHorizontal, Loader2 } from "lucide-react";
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
  return (
    <select aria-label={label} className="input-field w-auto max-w-[240px] font-mono text-xs" value={value} onChange={(e) => onChange(e.target.value)}>
      {!branches.some((b) => b.name === value) && <option value={value}>{value}</option>}
      {branches.map((b) => (
        <option key={b.name} value={b.name}>{b.name}</option>
      ))}
    </select>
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

const STATES: Record<PullState, { label: string; style: string }> = {
  OPEN: { label: "Open", style: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  DRAFT: { label: "Draft", style: "border-border bg-surface-muted text-ink-secondary" },
  MERGED: { label: "Merged", style: "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200" },
  CLOSED: { label: "Closed", style: "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200" },
};

export function PullStateBadge({ state }: { state: PullState }) {
  return <span className={cn("badge", STATES[state].style)}>{STATES[state].label}</span>;
}
