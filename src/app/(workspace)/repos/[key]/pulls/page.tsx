"use client";

import React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, GitPullRequest, Plus } from "lucide-react";
import { useGetPullsQuery } from "@/frontend/api/services/repo-api";
import { Pager, PullStateBadge, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { AvatarStack } from "@/frontend/components/ui/Badges";
import { cn, formatRelativeTime } from "@/shared/utils";

export default function PullsPage() {
  const repo = useRepo();
  const router = useRouter();
  const params = useSearchParams();
  const state = params.get("state") === "closed" ? "closed" : "open";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const { currentData, error } = useGetPullsQuery({ key: repo.projectKey, state, page });
  const base = `/repos/${repo.projectKey}/pulls`;

  return (
    <>
      <div className="flex items-center gap-2">
        {(["open", "closed"] as const).map((s) => (
          <Link key={s} href={`${base}?state=${s}`} aria-current={s === state ? "page" : undefined} className={cn("btn-ghost text-xs", s === state && "bg-surface-muted font-semibold text-ink")}>
            {s === "open" ? "Open" : "Merged and closed"}
          </Link>
        ))}
        {repo.canReview && <Link href={`${base}/new`} className="btn-primary ml-auto text-xs"><Plus size={13} /> New pull request</Link>}
      </div>
      {!currentData ? (
        <RepoStatus error={error} />
      ) : (
        <>
          <section aria-label="Pull requests" className="card divide-y divide-border">
            {currentData.items.map((pr) => (
              <Link key={pr.number} href={`${base}/${pr.number}`} className="flex items-center gap-3 px-4 py-3 text-[13px] hover:bg-surface-muted">
                <GitPullRequest size={16} className="shrink-0 text-ink-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{pr.title}</span>
                  <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                    #{pr.number} by {pr.author} · updated {formatRelativeTime(pr.updatedAt)} · <span className="font-mono">{pr.branch}</span> <ArrowRight size={11} /> <span className="font-mono">{pr.base}</span>
                  </span>
                </span>
                {pr.reviewers.length > 0 && (
                  <span className="flex shrink-0 items-center gap-2 text-xs text-ink-muted">
                    <span className="hidden sm:inline">{pr.reviewers.filter((r) => r.status === "APPROVED" && !r.isOutdated).length} of {pr.reviewers.length} approved</span>
                    <AvatarStack users={pr.reviewers.map((r) => r.user)} />
                  </span>
                )}
                <PullStateBadge state={pr.state} />
              </Link>
            ))}
            {currentData.items.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-ink-muted">{state === "open" ? "No open pull requests." : "Nothing merged or closed yet."}</p>
            )}
          </section>
          <Pager page={page} hasMore={currentData.hasMore} onChange={(next) => router.push(`${base}?state=${state}&page=${next}`)} />
        </>
      )}
    </>
  );
}
