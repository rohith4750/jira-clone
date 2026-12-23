"use client";

import React from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { ExternalLink, FileCode2, FileText, GitBranch, GitCommitHorizontal, GitPullRequest, Kanban, Lock } from "lucide-react";
import { useGetRepoQuery } from "@/frontend/api/services/repo-api";
import { RepoContext, RepoStatus } from "@/frontend/components/repo/RepoParts";
import { cn } from "@/shared/utils";

export default function RepoLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const key = String(useParams<{ key: string }>().key || "").toUpperCase();
  const { currentData: repo, error } = useGetRepoQuery(key);

  if (!repo) {
    return (
      <>
        <RepoStatus error={error} />
        {Boolean(error) && (
          <p className="text-center">
            <Link href="/repos" className="btn-secondary text-xs">All repositories</Link>
          </p>
        )}
      </>
    );
  }

  const base = `/repos/${repo.projectKey}`;
  const tabs = [
    { href: base, label: "Files", icon: FileCode2, active: pathname === base },
    { href: `${base}/commits`, label: "Commits", icon: GitCommitHorizontal, active: pathname.startsWith(`${base}/commits`) },
    { href: `${base}/branches`, label: `Branches (${repo.branches.length})`, icon: GitBranch, active: pathname === `${base}/branches` },
    { href: `${base}/pulls`, label: "Pull requests", icon: GitPullRequest, active: pathname.startsWith(`${base}/pulls`) },
  ];

  return (
    <RepoContext.Provider value={repo}>
      <header className="border-b border-border bg-surface-elevated px-4 pt-4 lg:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-base font-bold text-ink">
              <span className="truncate">{repo.name}</span>
              {repo.isPrivate && <span className="badge border-border bg-surface-muted text-ink-secondary"><Lock size={10} /> Private</span>}
            </h1>
            {repo.description && <p className="truncate text-xs text-ink-muted">{repo.description}</p>}
          </div>
          <Link href={`/projects/${repo.projectKey}/board`} className="btn-ghost text-xs"><Kanban size={13} /> Tickets</Link>
          <Link href={`/projects/${repo.projectKey}/pages`} className="btn-ghost text-xs"><FileText size={13} /> Docs</Link>
          <a href={repo.url} target="_blank" rel="noreferrer" className="btn-ghost text-xs"><ExternalLink size={13} /> GitHub</a>
        </div>
        <nav aria-label="Repository" className="mt-3 flex gap-1 overflow-x-auto">
          {tabs.map(({ href, label, icon: Icon, active }) => (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-[13px] font-medium text-ink-muted hover:text-ink",
                active && "border-[#1a6fbe] font-semibold text-ink dark:border-[#6face0]"
              )}
            >
              <Icon size={15} /> {label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="mx-auto max-w-[1400px] space-y-4 p-4 lg:p-6">{children}</div>
    </RepoContext.Provider>
  );
}
