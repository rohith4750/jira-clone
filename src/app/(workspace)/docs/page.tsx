"use client";

import React, { useState } from "react";
import Link from "next/link";
import { FileText, Search } from "lucide-react";
import { useGetDocsHomeQuery } from "@/frontend/api/services/pages-api";
import { useGetProjectsQuery } from "@/frontend/api/services/projects-api";
import { RepoStatus } from "@/frontend/components/repo/RepoParts";
import { useDebouncedValue } from "@/frontend/hooks/useDebouncedValue";
import { formatRelativeTime } from "@/shared/utils";

export default function DocsHomePage() {
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 250);
  const { data, error } = useGetDocsHomeQuery(q);
  const { data: projects = [] } = useGetProjectsQuery({ compact: true });

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-ink">All docs</h1>
          <p className="text-sm text-ink-muted">Plans, notes and decisions from every project.</p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input className="input-field pl-9" aria-label="Search all docs" placeholder="Search all docs…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <section aria-label="Projects" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {projects.map((p) => {
          const count = data?.counts[p.id] ?? 0;
          return (
            <Link key={p.id} href={`/projects/${p.key}/pages`} className="card flex items-center gap-3 p-4 transition hover:border-[#1a6fbe]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ backgroundColor: p.color }}>{p.key.slice(0, 2)}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-ink">{p.name}</span>
                <span className="text-xs text-ink-muted">{count} {count === 1 ? "page" : "pages"}</span>
              </span>
            </Link>
          );
        })}
      </section>

      <section aria-label={q ? "Search results" : "Recently edited"} className="card">
        <h2 className="border-b border-border px-4 py-3 text-sm font-bold text-ink">{q ? "Search results" : "Recently edited"}</h2>
        {!data ? (
          <RepoStatus error={error} />
        ) : data.pages.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-muted">{q ? `No docs contain “${q}”.` : "No docs yet. Open a project above to write the first one."}</p>
        ) : (
          <div className="divide-y divide-border">
            {data.pages.map((page) => (
              <Link key={page.id} href={`/projects/${page.project.key}/pages/${page.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-surface-muted">
                <FileText size={15} className="shrink-0 text-ink-muted" />
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{page.title}</span>
                <span className="hidden shrink-0 items-center gap-1.5 text-xs text-ink-muted sm:flex">
                  <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: page.project.color }} /> {page.project.name}
                </span>
                <span className="shrink-0 text-xs text-ink-muted">
                  {formatRelativeTime(page.editedAt)}
                  {page.updatedBy && ` by ${page.updatedBy.name}`}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
