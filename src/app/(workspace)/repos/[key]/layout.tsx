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
    { href: `${base}/branches`, label: "Branches", count: repo.branches.length, icon: GitBranch, active: pathname === `${base}/branches` },
    { href: `${base}/pulls`, label: "Pull requests", icon: GitPullRequest, active: pathname.startsWith(`${base}/pulls`) },
  ];

  return (
    <RepoContext.Provider value={repo}>
      <header className="border-b border-border bg-surface-elevated px-4 pt-5 lg:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
          <span className="icon-tile tone-blue h-11 w-11"><FileCode2 size={21} /></span>
          <div className="min-w-0 flex-1 basis-[calc(100%-56px)] sm:basis-0">
            <h1 className="flex items-center gap-2 text-xl font-bold leading-7 text-ink">
              <span className="truncate">{repo.name}</span>
              {repo.isPrivate && <span className="badge border-border bg-surface-muted text-ink-secondary"><Lock size={10} /> Private</span>}
            </h1>
            {repo.description && <p className="truncate text-[13px] text-ink-muted">{repo.description}</p>}
          </div>
          <Link href={`/projects/${repo.projectKey}/board`} className="btn-secondary"><Kanban size={14} /> Tickets</Link>
          <Link href={`/projects/${repo.projectKey}/pages`} className="btn-secondary"><FileText size={14} /> Docs</Link>
          <a href={repo.url} target="_blank" rel="noreferrer" className="btn-secondary"><ExternalLink size={14} /> GitHub</a>
        </div>
        <nav aria-label="Repository" className="mt-4 flex gap-1 overflow-x-auto">
          {tabs.map(({ href, label, count, icon: Icon, active }) => (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 whitespace-nowrap border-b-2 border-transparent px-3 pb-3 pt-2 text-sm transition font-medium text-ink-muted hover:text-ink",
                active && "border-[#1a6fbe] font-semibold text-ink dark:border-[#6face0]"
              )}
            >
              <Icon size={16} /> {label}
              {count !== undefined && <span className="count">{count}</span>}
            </Link>
          ))}
        </nav>
      </header>
      <div className="mx-auto max-w-[1400px] space-y-5 p-4 lg:p-6">{children}</div>
    </RepoContext.Provider>
  );
}
