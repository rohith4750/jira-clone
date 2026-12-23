"use client";

import React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GitPullRequest, Plus } from "lucide-react";
import { useGetPullsQuery } from "@/frontend/api/services/repo-api";
import { BranchFlow, Pager, PullStateIcon, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { AvatarStack } from "@/frontend/components/ui/Badges";
import { formatRelativeTime } from "@/shared/utils";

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
      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Filter" className="segmented">
          {(["open", "closed"] as const).map((s) => (
            <Link key={s} href={`${base}?state=${s}`} aria-current={s === state ? "page" : undefined} className="segmented-item">
              {s === "open" ? "Open" : "Merged and closed"}
            </Link>
          ))}
        </nav>
        {repo.canReview && <Link href={`${base}/new`} className="btn-primary ml-auto"><Plus size={15} /> New pull request</Link>}
      </div>
      {!currentData ? (
        <RepoStatus error={error} />
      ) : (
        <>
          <section aria-label="Pull requests" className="card divide-y divide-border overflow-hidden">
            {currentData.items.map((pr) => (
              <Link key={pr.number} href={`${base}/${pr.number}`} className="flex items-center gap-4 px-5 py-4 text-[13px] transition hover:bg-surface-muted/60">
                <PullStateIcon state={pr.state} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-ink">{pr.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                    <span>#{pr.number} by {pr.author} · updated {formatRelativeTime(pr.updatedAt)}</span>
                    <BranchFlow from={pr.branch} to={pr.base} />
                  </span>
                </span>
                {pr.reviewers.length > 0 && (
                  <span className="flex shrink-0 items-center gap-2 text-xs text-ink-muted">
                    <span className="hidden sm:inline">{pr.reviewers.filter((r) => r.status === "APPROVED" && !r.isOutdated).length} of {pr.reviewers.length} approved</span>
                    <AvatarStack users={pr.reviewers.map((r) => r.user)} />
                  </span>
                )}
              </Link>
            ))}
            {currentData.items.length === 0 && (
              <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
                <span className="icon-tile tone-blue h-12 w-12"><GitPullRequest size={22} /></span>
                <p className="text-sm font-semibold text-ink">{state === "open" ? "No open pull requests" : "Nothing merged or closed yet"}</p>
              </div>
            )}
          </section>
          <Pager page={page} hasMore={currentData.hasMore} onChange={(next) => router.push(`${base}?state=${state}&page=${next}`)} />
        </>
      )}
    </>
  );
}
