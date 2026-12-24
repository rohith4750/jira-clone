"use client";

import React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GitPullRequest, Plus } from "lucide-react";
import { useGetPullsQuery } from "@/frontend/api/services/repo-api";
import { BranchRow } from "@/frontend/components/repo/BranchRow";
import { PushGuideButton } from "@/frontend/components/repo/PushGuide";
import { BranchFlow, Pager, PULL_STATES, RepoRow, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { AvatarStack } from "@/frontend/components/ui/Badges";
import { EmptyState, Section, TONE_CLASS } from "@/frontend/components/ui/PageParts";
import { useBranches } from "@/frontend/hooks/useBranches";
import { cn, formatRelativeTime } from "@/shared/utils";

const MAX_READY = 5;

export default function PullsPage() {
  const repo = useRepo();
  const router = useRouter();
  const params = useSearchParams();
  const state = params.get("state") === "closed" ? "closed" : "open";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const { currentData, error } = useGetPullsQuery({ key: repo.projectKey, state, page });
  const { branches, ready, isLoading } = useBranches();
  const base = `/repos/${repo.projectKey}/pulls`;
  const showReady = state === "open" && repo.canReview && ready.length > 0;
  const knowsBranches = branches.some((b) => b.details);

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
        {repo.canReview && (
          <div className="ml-auto flex flex-wrap gap-2">
            <PushGuideButton />
            <Link href={`${base}/new`} className={showReady ? "btn-secondary" : "btn-primary"}><Plus size={15} /> New pull request</Link>
          </div>
        )}
      </div>

      {showReady && (
        <Section
          title="Pushed and ready"
          count={ready.length}
          description={`These branches have code that isn't in ${repo.defaultBranch} yet. Create a pull request to have it reviewed and merged.`}
          actions={ready.length > MAX_READY && <Link href={`/repos/${repo.projectKey}/branches?show=progress`} className="btn-ghost">See all</Link>}
        >
          <div className="divide-y divide-border border-t border-border">
            {ready.slice(0, MAX_READY).map((b) => <BranchRow key={b.name} branch={b} highlight />)}
          </div>
        </Section>
      )}

      {!currentData ? (
        <RepoStatus error={error} />
      ) : (
        <>
          <Section title={state === "open" ? "Open pull requests" : "Merged and closed"}>
            <div className="divide-y divide-border border-t border-border">
              {currentData.items.map((pr) => {
                const { label, tone, icon } = PULL_STATES[pr.state];
                return (
                  <RepoRow
                    key={pr.number}
                    tone={tone}
                    icon={icon}
                    title={<Link href={`${base}/${pr.number}`} className="row-link truncate">{pr.title}</Link>}
                    meta={<span className="truncate">#{pr.number} by {pr.author} · updated {formatRelativeTime(pr.updatedAt)}</span>}
                  >
                    <BranchFlow from={pr.branch} to={pr.base} />
                    {pr.reviewers.length > 0 && (
                      <>
                        <span className="text-xs text-ink-muted">{pr.reviewers.filter((r) => r.status === "APPROVED" && !r.isOutdated).length} of {pr.reviewers.length} approved</span>
                        <AvatarStack users={pr.reviewers.map((r) => r.user)} />
                      </>
                    )}
                    <span className={cn("tag", TONE_CLASS[tone])}>{label}</span>
                  </RepoRow>
                );
              })}
              {currentData.items.length === 0 &&
                (state === "closed" ? (
                  <EmptyState icon={GitPullRequest} title="Nothing merged or closed yet" />
                ) : (
                  <EmptyState icon={GitPullRequest} title="No open pull requests">
                    {showReady
                      ? "Create one from a branch above."
                      : repo.canReview && !isLoading && knowsBranches && `All pushed code is already in ${repo.defaultBranch} or in review. When you push a branch with new code, it appears here.`}
                  </EmptyState>
                ))}
            </div>
          </Section>
          <Pager page={page} hasMore={currentData.hasMore} onChange={(next) => router.push(`${base}?state=${state}&page=${next}`)} />
        </>
      )}
    </>
  );
}
