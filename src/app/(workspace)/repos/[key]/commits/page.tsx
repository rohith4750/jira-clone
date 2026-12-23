"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useGetCommitsQuery } from "@/frontend/api/services/repo-api";
import { BranchSelect, CommitRow, Pager, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";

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
          <section aria-label="Commits" className="card divide-y divide-border">
            {currentData.items.map((commit) => (
              <CommitRow key={commit.sha} commit={commit} projectKey={repo.projectKey} />
            ))}
            {currentData.items.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-muted">No commits here.</p>}
          </section>
          <Pager page={page} hasMore={currentData.hasMore} onChange={(next) => go(ref, next)} />
        </>
      )}
    </>
  );
}
