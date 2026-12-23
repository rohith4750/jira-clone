"use client";

import React from "react";
import Link from "next/link";
import { GitBranch, Lock } from "lucide-react";
import { NewBranchButton } from "@/frontend/components/repo/NewBranchButton";
import { useRepo } from "@/frontend/components/repo/RepoParts";

export default function BranchesPage() {
  const repo = useRepo();
  return (
    <>
      <div className="flex justify-end"><NewBranchButton from={repo.defaultBranch} /></div>
      <section aria-label="Branches" className="card divide-y divide-border">
        {repo.branches.map((branch) => (
          <div key={branch.name} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
            <GitBranch size={15} className="shrink-0 text-ink-muted" />
            <Link href={`/repos/${repo.projectKey}?${new URLSearchParams({ ref: branch.name })}`} className="min-w-0 flex-1 truncate font-mono font-semibold text-ink hover:underline">
              {branch.name}
            </Link>
            {branch.name === repo.defaultBranch && <span className="badge border-border bg-surface-muted text-ink-secondary">Main branch</span>}
            {branch.isProtected && <span className="badge border-border bg-surface-muted text-ink-secondary"><Lock size={10} /> Protected</span>}
            {repo.canReview && branch.name !== repo.defaultBranch && (
              <Link href={`/repos/${repo.projectKey}/pulls/new?${new URLSearchParams({ from: branch.name })}`} className="btn-ghost text-xs">New pull request</Link>
            )}
            <Link href={`/repos/${repo.projectKey}/commits?${new URLSearchParams({ ref: branch.name })}`} className="btn-ghost text-xs">Commits</Link>
          </div>
        ))}
        {repo.branches.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink-muted">No branches yet.</p>}
      </section>
    </>
  );
}
