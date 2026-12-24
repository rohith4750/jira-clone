"use client";

import React, { useState } from "react";
import Link from "next/link";
import { IconButton, Menu, MenuItem } from "@mui/material";
import { format } from "date-fns";
import { ArrowDown, ArrowUp, Lock, MoreHorizontal } from "lucide-react";
import { authorColor, useRepo } from "@/frontend/components/repo/RepoParts";
import { Avatar } from "@/frontend/components/ui/Badges";
import type { Branch } from "@/frontend/hooks/useBranches";
import { useAppActions } from "@/frontend/store/hooks";
import type { BranchState } from "@/shared/types/repo";
import { cn, formatRelativeTime, plural } from "@/shared/utils";

type SortBy = "name" | "behind" | "ahead" | "updated";

const STATES: Record<BranchState, { label: string; tone: string }> = {
  IN_REVIEW: { label: "In review", tone: "tone-green" },
  IN_PROGRESS: { label: "In progress", tone: "tone-blue" },
  MERGED: { label: "Merged", tone: "tone-violet" },
};

const sortValue = (branch: Branch, by: SortBy): string | number | null =>
  by === "name" ? branch.name.toLowerCase() : by === "updated" ? (branch.details?.lastCommit?.date ?? null) : (branch.details?.[by] ?? null);

function compare(a: Branch, b: Branch, by: SortBy, descending: boolean): number {
  const [x, y] = [sortValue(a, by), sortValue(b, by)];
  if (x === y) return a.name.localeCompare(b.name);
  // What isn't known goes last either way
  if (x === null) return 1;
  if (y === null) return -1;
  return (x < y ? -1 : 1) * (descending ? -1 : 1);
}

/** Every branch on one line. The main branch stays on top, whatever the order. */
export function BranchTable({ branches }: { branches: Branch[] }) {
  const repo = useRepo();
  const [sort, setSort] = useState<{ by: SortBy; descending: boolean }>({ by: "updated", descending: true });
  const isMain = (b: Branch) => b.name === repo.defaultBranch;
  const sorted = [...branches].sort((a, b) => Number(isMain(b)) - Number(isMain(a)) || compare(a, b, sort.by, sort.descending));
  const most = Math.max(1, ...branches.flatMap((b) => [b.details?.ahead ?? 0, b.details?.behind ?? 0]));

  const heading = (by: SortBy, label: string) => {
    const active = sort.by === by;
    const Icon = active && !sort.descending ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        onClick={() => setSort({ by, descending: active ? !sort.descending : by !== "name" })}
        className={cn("inline-flex items-center gap-1 rounded font-semibold hover:text-ink", active && "text-ink")}
      >
        {label} <Icon size={13} className={active ? "" : "opacity-30"} />
      </button>
    );
  };
  const order = (...columns: SortBy[]) => (columns.includes(sort.by) ? (sort.descending ? "descending" : "ascending") : undefined);

  return (
    <section aria-label="Branches" className="card overflow-hidden">
      <table className="w-full table-fixed text-left text-[13px]">
        <thead className="border-b border-border bg-surface-muted/60 text-xs text-ink-muted">
          <tr className="h-10">
            <th scope="col" aria-sort={order("name")} className="pl-5 pr-3">{heading("name", "Branch")}</th>
            <th scope="col" aria-sort={order("behind", "ahead")} className="hidden w-48 px-3 md:table-cell">
              <span className="grid grid-cols-2 gap-3"><span className="text-right">{heading("behind", "Behind")}</span>{heading("ahead", "Ahead")}</span>
            </th>
            <th scope="col" aria-sort={order("updated")} className="hidden w-44 px-3 sm:table-cell">{heading("updated", "Updated")}</th>
            <th scope="col" className="w-32 whitespace-nowrap px-3 font-semibold">Pull request</th>
            <th scope="col" className="w-14 pr-3 text-right font-semibold"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {sorted.map((b) => <BranchLine key={b.name} branch={b} isMain={isMain(b)} most={most} />)}
        </tbody>
      </table>
    </section>
  );
}

function BranchLine({ branch, isMain, most }: { branch: Branch; isMain: boolean; most: number }) {
  const repo = useRepo();
  const { toast } = useAppActions();
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);
  const base = `/repos/${repo.projectKey}`;
  const { details } = branch;
  const commit = details?.lastCommit;
  const files = `${base}?${new URLSearchParams({ ref: branch.name })}`;
  const newPull = `${base}/pulls/new?${new URLSearchParams({ from: branch.name })}`;
  const canCreate = repo.canReview && !isMain && (!details || (details.state === "IN_PROGRESS" && details.ahead !== 0));
  const close = () => setMenuAt(null);

  const copyName = async () => {
    close();
    try {
      await navigator.clipboard.writeText(branch.name);
      toast("Branch name copied");
    } catch {
      toast("Your browser didn't allow copying.", "error");
    }
  };

  return (
    <tr className={cn("h-[52px] transition hover:bg-surface-muted/60", isMain && "bg-surface-muted/40")}>
      <td className="py-2 pl-5 pr-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 lg:flex-nowrap">
          <Link href={files} title={branch.name} className="min-w-0 max-w-full truncate text-sm font-medium text-ink hover:underline">{branch.name}</Link>
          {isMain && <span className="tag tone-gray">Main branch</span>}
          {branch.isProtected && <span className="tag tone-gray"><Lock size={11} /> Protected</span>}
          {!isMain && details && <span className={cn("tag", STATES[details.state].tone)}>{STATES[details.state].label}</span>}
        </div>
      </td>
      <td className="hidden px-3 md:table-cell">{!isMain && details && <AheadBehind ahead={details.ahead} behind={details.behind} most={most} main={repo.defaultBranch} />}</td>
      <td className="hidden px-3 sm:table-cell">
        {commit && (
          <span className="flex items-center gap-2 whitespace-nowrap text-ink-secondary" title={`${commit.author}, ${formatRelativeTime(commit.date)}: ${commit.message}`}>
            <Avatar name={commit.author} color={authorColor(commit.author)} /> {format(new Date(commit.date), "MMM d, yyyy")}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-3">
        {details?.pull && !isMain ? (
          <Link href={`${base}/pulls/${details.pull.number}`} title={details.pull.title} className="font-medium text-[#1a6fbe] hover:underline dark:text-[#6face0]">
            #{details.pull.number}{details.pull.state === "DRAFT" && " draft"}
          </Link>
        ) : canCreate && (
          <Link href={newPull} aria-label={`Create a pull request from ${branch.name}`} className="font-medium text-[#1a6fbe] hover:underline dark:text-[#6face0]">Create</Link>
        )}
      </td>
      <td className="pr-3 text-right">
        <IconButton size="small" aria-label={`Actions for ${branch.name}`} aria-haspopup="menu" aria-expanded={Boolean(menuAt)} onClick={(e) => setMenuAt(e.currentTarget)}>
          <MoreHorizontal size={16} />
        </IconButton>
        <Menu anchorEl={menuAt} open={Boolean(menuAt)} onClose={close}>
          <MenuItem component={Link} href={files} onClick={close}>View files</MenuItem>
          <MenuItem component={Link} href={`${base}/commits?${new URLSearchParams({ ref: branch.name })}`} onClick={close}>View commits</MenuItem>
          {canCreate && <MenuItem component={Link} href={newPull} onClick={close}>Create pull request</MenuItem>}
          <MenuItem onClick={copyName}>Copy name</MenuItem>
          <MenuItem component="a" href={`${repo.url}/tree/${branch.name.split("/").map(encodeURIComponent).join("/")}`} target="_blank" rel="noreferrer" onClick={close}>Open on GitHub</MenuItem>
        </Menu>
      </td>
    </tr>
  );
}

/** Two bars from the middle: what the branch lacks to the left, what it adds to the right */
function AheadBehind({ ahead, behind, most, main }: { ahead: number | null; behind: number | null; most: number; main: string }) {
  if (ahead === null || behind === null) return null;
  // Square root, so 2 commits still show beside 500
  const width = (count: number) => `${Math.sqrt(count / most) * 100}%`;
  return (
    <div className="grid grid-cols-2 text-xs tabular-nums text-ink-secondary" title={`${plural(behind, "commit")} behind ${main}, ${ahead} ahead`}>
      <div className="border-r border-border-strong pr-1.5 text-right">
        <div className="ml-auto h-1.5 rounded-l-full bg-slate-400" style={{ width: width(behind) }} />
        {behind}
      </div>
      <div className="pl-1.5">
        <div className="h-1.5 rounded-r-full bg-[#1a6fbe] dark:bg-[#6face0]" style={{ width: width(ahead) }} />
        {ahead}
      </div>
    </div>
  );
}
