"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format, isToday, isYesterday } from "date-fns";
import { GitCommitHorizontal } from "lucide-react";
import { useGetCommitsQuery } from "@/frontend/api/services/repo-api";
import { BranchSelect, CommitRow, Pager, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { EmptyState, Section } from "@/frontend/components/ui/PageParts";
import type { CommitItem } from "@/shared/types/repo";

function dayOf({ date }: CommitItem): string {
  if (!date) return "Unknown date";
  const day = new Date(date);
  return isToday(day) ? "Today" : isYesterday(day) ? "Yesterday" : format(day, "EEEE, d MMMM yyyy");
}

/** Commits that follow each other on the same day. A merge can bring in older ones, so a day may come twice. */
function groupByDay(commits: CommitItem[]) {
  const days: Array<{ day: string; commits: CommitItem[] }> = [];
  for (const commit of commits) {
    const day = dayOf(commit);
    const last = days[days.length - 1];
    if (last?.day === day) last.commits.push(commit);
    else days.push({ day, commits: [commit] });
  }
  return days;
}

export default function CommitsPage() {
  const repo = useRepo();
  const router = useRouter();
  const params = useSearchParams();
  const ref = params.get("ref") || repo.defaultBranch;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const { currentData, error } = useGetCommitsQuery({ key: repo.projectKey, ref, page });
  const go = (nextRef: string, nextPage: number) =>
    router.push(`/repos/${repo.projectKey}/commits?${new URLSearchParams({ ref: nextRef, page: String(nextPage) })}`);

  return (
    <>
      <BranchSelect value={ref} onChange={(branch) => go(branch, 1)} />
      {!currentData ? (
        <RepoStatus error={error} />
      ) : (
        <>
          {groupByDay(currentData.items).map(({ day, commits }) => (
            <Section key={commits[0].sha} title={day} count={commits.length}>
              <div className="divide-y divide-border border-t border-border">
                {commits.map((commit) => <CommitRow key={commit.sha} commit={commit} projectKey={repo.projectKey} />)}
              </div>
            </Section>
          ))}
          {currentData.items.length === 0 && <section className="card"><EmptyState icon={GitCommitHorizontal} title="No commits here" /></section>}
          <Pager page={page} hasMore={currentData.hasMore} onChange={(next) => go(ref, next)} />
        </>
      )}
    </>
  );
}
