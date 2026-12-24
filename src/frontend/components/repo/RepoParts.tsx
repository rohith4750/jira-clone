"use client";

import React from "react";
import Link from "next/link";
import { MenuItem, Select } from "@mui/material";
import { ArrowRight, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, Loader2 } from "lucide-react";
import { getErrorMessage } from "@/frontend/api/errors";
import { TicketText } from "@/frontend/components/repo/RepoText";
import { Avatar } from "@/frontend/components/ui/Badges";
import { TONE_CLASS, type Tone } from "@/frontend/components/ui/PageParts";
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

export function BranchSelect({
  value,
  onChange,
  label = "Branch",
  hint,
  className = "min-w-[180px] max-w-[280px]",
}: {
  value: string;
  label?: string;
  /** A few words beside a branch in the list */
  hint?: (branch: string) => string | null;
  onChange: (branch: string) => void;
  className?: string;
}) {
  const { branches } = useRepo();
  const known = branches.map((b) => b.name);
  // The value can also be a commit, or a branch that is gone
  const names = !value || known.includes(value) ? known : [value, ...known];
  return (
    <Select
      size="small"
      className={className}
      inputProps={{ "aria-label": label }}
      displayEmpty
      value={value}
      renderValue={(name) =>
        name ? <span title={name} className="block truncate font-mono text-xs">{name}</span> : <span className="text-[13px] text-ink-muted">Choose a branch</span>
      }
      onChange={(e) => onChange(e.target.value)}
    >
      {names.map((name) => (
        <MenuItem key={name} value={name}>
          <span title={name} className="truncate font-mono text-xs">{name}</span>
          {hint?.(name) && <span className="ml-auto pl-6 text-xs text-ink-muted">{hint(name)}</span>}
        </MenuItem>
      ))}
    </Select>
  );
}

/** One line of any list here: what it is, a line about it, and labels and buttons on the right */
export function RepoRow({
  icon: Icon,
  tone = "blue",
  lead,
  title,
  meta,
  children,
}: {
  icon?: React.ComponentType<{ size?: number }>;
  tone?: Tone;
  /** In place of the icon */
  lead?: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2.5 px-5 py-3.5 text-[13px] transition hover:bg-surface-muted/60">
      {lead ?? (Icon && <span className={cn("icon-tile h-10 w-10", TONE_CLASS[tone])}><Icon size={18} /></span>)}
      <div className="min-w-0 flex-1 basis-[calc(100%-56px)] sm:basis-56">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold leading-5 text-ink">{title}</div>
        {meta && <div className="mt-0.5 flex min-w-0 gap-1 text-xs text-ink-muted">{meta}</div>}
      </div>
      {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

const AUTHOR_COLORS = ["#1a6fbe", "#0b7e8f", "#7c3aed", "#b83434", "#8a6104", "#0f6243"];
/** GitHub accounts have no color here, so each name always gets the same one */
export const authorColor = (name: string) => AUTHOR_COLORS[Array.from(name).reduce((sum, c) => sum + c.charCodeAt(0), 0) % AUTHOR_COLORS.length];

export function CommitRow({ commit, projectKey }: { commit: CommitItem; projectKey: string }) {
  return (
    <RepoRow
      lead={<Avatar name={commit.author} color={authorColor(commit.author)} size="md" />}
      title={<span className="truncate"><TicketText>{commit.message.split("\n")[0]}</TicketText></span>}
      meta={<span className="truncate">{commit.author}{commit.date && ` · ${formatRelativeTime(commit.date)}`}</span>}
    >
      <Link href={`/repos/${projectKey}/commits/${commit.sha}`} className="row-link rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink-secondary">
        {commit.sha.slice(0, 7)}
      </Link>
    </RepoRow>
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

export const PULL_STATES: Record<PullState, { label: string; tone: Tone; icon: typeof GitMerge }> = {
  OPEN: { label: "Open", tone: "green", icon: GitPullRequest },
  DRAFT: { label: "Draft", tone: "gray", icon: GitPullRequestDraft },
  MERGED: { label: "Merged", tone: "violet", icon: GitMerge },
  CLOSED: { label: "Closed", tone: "red", icon: GitPullRequestClosed },
};

export function PullStateBadge({ state }: { state: PullState }) {
  const { label, tone, icon: Icon } = PULL_STATES[state];
  return <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold", TONE_CLASS[tone])}><Icon size={14} /> {label}</span>;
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
