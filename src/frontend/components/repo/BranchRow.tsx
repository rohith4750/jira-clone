"use client";

import React from "react";
import Link from "next/link";
import { GitBranch, GitPullRequest, Lock } from "lucide-react";
import { RepoRow, useRepo } from "@/frontend/components/repo/RepoParts";
import type { Tone } from "@/frontend/components/ui/PageParts";
import type { Branch } from "@/frontend/hooks/useBranches";
import { cn, formatRelativeTime, plural } from "@/shared/utils";

/** "feature/login" with the part that tells branches apart standing out */
function BranchName({ name }: { name: string }) {
  const cut = name.lastIndexOf("/") + 1;
  return <>{cut > 0 && <span className="font-normal text-ink-muted">{name.slice(0, cut)}</span>}{name.slice(cut)}</>;
}

/** One branch: its last commit, how it compares with the main branch, and what to do next */
export function BranchRow({ branch, tone = "blue", icon = GitBranch, highlight = false }: { branch: Branch; tone?: Tone; icon?: typeof GitBranch; highlight?: boolean }) {
  const repo = useRepo();
  const base = `/repos/${repo.projectKey}`;
  const isMain = branch.name === repo.defaultBranch;
  const { details } = branch;
  const commit = details?.lastCommit;
  const hasWork = details?.ahead !== 0;
  const isMerged = details?.state === "MERGED";

  return (
    <RepoRow
      tone={tone}
      icon={icon}
      title={
        <>
          <Link href={`${base}?${new URLSearchParams({ ref: branch.name })}`} title={`Files in ${branch.name}`} className="truncate font-mono hover:underline">
            <BranchName name={branch.name} />
          </Link>
          {isMain && <span className="tag tone-blue">Main branch</span>}
          {branch.isProtected && <span className="tag tone-gray"><Lock size={11} /> Protected</span>}
        </>
      }
      meta={
        commit && (
          <>
            <span className="truncate" title={commit.message}>{commit.message}</span>
            <span className="shrink-0">· {commit.author}, {formatRelativeTime(commit.date)}</span>
          </>
        )
      }
    >
      {!isMain && details && (
        <>
          {details.pull && (
            <Link href={`${base}/pulls/${details.pull.number}`} title={details.pull.title} className="tag tone-gray hover:underline">
              <GitPullRequest size={12} /> #{details.pull.number}{details.pull.state === "DRAFT" && " draft"}
            </Link>
          )}
          {!isMerged && details.ahead !== null && (
            <span className={cn("tag", hasWork ? "tone-blue" : "tone-gray")}>{hasWork ? plural(details.ahead, "new commit") : "No changes yet"}</span>
          )}
          {!isMerged && Boolean(details.behind) && (
            <span className="tag tone-amber" title={`${repo.defaultBranch} has ${plural(details.behind ?? 0, "commit")} that this branch doesn't`}>
              {details.behind} behind
            </span>
          )}
        </>
      )}
      {repo.canReview && !isMain && hasWork && (!details || details.state === "IN_PROGRESS") && (
        <Link href={`${base}/pulls/new?${new URLSearchParams({ from: branch.name })}`} className={highlight ? "btn-primary" : "btn-secondary"}>
          <GitPullRequest size={14} /> Create pull request
        </Link>
      )}
      {!highlight && <Link href={`${base}/commits?${new URLSearchParams({ ref: branch.name })}`} className="btn-ghost">Commits</Link>}
    </RepoRow>
  );
}
