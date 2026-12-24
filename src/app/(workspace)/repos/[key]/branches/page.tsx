"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MenuItem } from "@mui/material";
import { GitBranch, Search } from "lucide-react";
import { getErrorMessage } from "@/frontend/api/errors";
import { BranchTable } from "@/frontend/components/repo/BranchTable";
import { NewBranchButton } from "@/frontend/components/repo/NewBranchButton";
import { RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { EmptyState, SelectField } from "@/frontend/components/ui/PageParts";
import { useBranches, type Branch } from "@/frontend/hooks/useBranches";
import type { BranchState } from "@/shared/types/repo";

const FILTERS: Array<{ state: BranchState; slug: string; label: string }> = [
  { state: "IN_PROGRESS", slug: "progress", label: "In progress" },
  { state: "IN_REVIEW", slug: "review", label: "In review" },
  { state: "MERGED", slug: "merged", label: "Merged" },
];

/** "feature" for feature/login. Empty for a name without a slash. */
const typeOf = (branch: Branch) => (branch.name.includes("/") ? branch.name.split("/")[0] : "");

export default function BranchesPage() {
  const repo = useRepo();
  const show = useSearchParams().get("show");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const { branches, isLoading, error } = useBranches();
  if (isLoading) return <RepoStatus />;

  const q = search.trim().toLowerCase();
  const types = [...new Set(branches.map(typeOf).filter(Boolean))].sort();
  const found = branches.filter(
    (b) => (!type || typeOf(b) === type) && (b.name.toLowerCase().includes(q) || b.details?.lastCommit?.author.toLowerCase().includes(q))
  );
  // The main branch has no state of its own
  const inState = (state: BranchState) => found.filter((b) => b.name !== repo.defaultBranch && b.details?.state === state);
  const selected = FILTERS.find((f) => f.slug === show);
  const shown = selected ? inState(selected.state) : found;
  const base = `/repos/${repo.projectKey}/branches`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input className="input-field pl-8" aria-label="Search branches" placeholder="Search by branch or person…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {branches.some((b) => b.details) && (
          <nav aria-label="Filter" className="segmented">
            {[{ slug: "", label: "All", count: found.length }, ...FILTERS.map((f) => ({ slug: f.slug, label: f.label, count: inState(f.state).length }))].map((f) => (
              <Link key={f.slug} href={f.slug ? `${base}?show=${f.slug}` : base} aria-current={f.slug === (selected?.slug ?? "") ? "page" : undefined} className="segmented-item">
                {f.label} <span className="count">{f.count}</span>
              </Link>
            ))}
          </nav>
        )}
        {types.length > 0 && (
          <SelectField label="Branch type" hideLabel value={type} onChange={setType} className="w-40">
            <MenuItem value="">All types</MenuItem>
            {types.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
          </SelectField>
        )}
        <div className="ml-auto"><NewBranchButton from={repo.defaultBranch} /></div>
      </div>

      {Boolean(error) && (
        <p role="alert" className="card px-5 py-3 text-[13px] text-ink-secondary">Only the names can be shown. {getErrorMessage(error, "GitHub isn't responding. Try again in a moment.")}</p>
      )}

      {shown.length > 0 ? (
        <BranchTable branches={shown} />
      ) : (
        <section className="card">
          <EmptyState icon={GitBranch} title={q || type ? "No branches match" : branches.length === 0 ? "No branches yet" : "No branches here right now"} />
        </section>
      )}
    </>
  );
}
