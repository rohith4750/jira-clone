"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileCode2, Lock, Plus } from "lucide-react";
import { useCreateRepoMutation, useGetReposQuery } from "@/frontend/api/services/repo-api";
import { RepoStatus } from "@/frontend/components/repo/RepoParts";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { Modal } from "@/frontend/components/ui/Modal";
import { useBusy } from "@/frontend/hooks/useBusy";
import { formatRelativeTime } from "@/shared/utils";

export default function ReposPage() {
  const router = useRouter();
  const { data, error } = useGetReposQuery();
  const [createRepo] = useCreateRepoMutation();
  const { submit, isBusy } = useBusy();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ projectKey: "", name: "", description: "", isPrivate: true });

  if (!data) return <RepoStatus error={error} />;
  const canCreate = Boolean(data.owner) && data.available.length > 0;

  const handleCreate = async () => {
    const { data: created } = await createRepo(form);
    if (!created) return;
    setCreating(false);
    router.push(`/repos/${form.projectKey}`);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold leading-8 text-ink">Repositories</h1>
          <p className="text-sm text-ink-muted">The code of each project. It is stored on GitHub.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setForm({ projectKey: data.available[0].key, name: "", description: "", isPrivate: true });
              setCreating(true);
            }}
          >
            <Plus size={15} /> New Repository
          </button>
        )}
      </div>

      {!data.owner && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          PyRepo isn&apos;t connected to GitHub yet, so it only shows public repositories and can&apos;t comment, approve or merge. An administrator can connect it by setting GITHUB_TOKEN and GITHUB_OWNER on the server.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.repos.map((repo) => {
          const content = (
            <>
              <span className="flex items-center gap-3">
                <span className={`icon-tile h-11 w-11 ${repo.problem ? "tone-amber" : "tone-blue"}`}>
                  {repo.problem ? <AlertTriangle size={20} /> : <FileCode2 size={20} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[15px] font-bold text-ink">{repo.name.split("/")[1]}</span>
                    {repo.isPrivate && <Lock size={13} className="shrink-0 text-ink-muted" aria-label="Private" />}
                  </span>
                  <span className="block truncate text-xs text-ink-muted">{repo.name.split("/")[0]}</span>
                </span>
              </span>
              <span className="mt-4 line-clamp-2 min-h-[40px] flex-1 text-[13px] leading-5 text-ink-secondary">{repo.problem ?? (repo.description || "No description")}</span>
              <span className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs text-ink-muted">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: repo.projectColor }} />
                <span className="truncate">{repo.projectName}</span>
                <span className="ml-auto shrink-0">
                  {repo.language}
                  {repo.pushedAt && `${repo.language ? " · " : ""}${formatRelativeTime(repo.pushedAt)}`}
                </span>
              </span>
            </>
          );
          return repo.problem ? (
            <div key={repo.projectKey} className="card flex flex-col p-5">{content}</div>
          ) : (
            <Link key={repo.projectKey} href={`/repos/${repo.projectKey}`} className="card card-link flex flex-col p-5">{content}</Link>
          );
        })}
      </div>
      {data.repos.length === 0 && <p className="card px-4 py-10 text-center text-sm text-ink-muted">No project has a repository yet.</p>}
      <p className="text-xs text-ink-muted">To use a repository you already have, enter its name in the project&apos;s Settings, under GitHub.</p>

      <Modal open={creating} onClose={() => setCreating(false)} title="New repository" description={`Created on GitHub under ${data.owner}.`}>
        <form onSubmit={submit("create", handleCreate)} className="space-y-4">
          <div>
            <label htmlFor="repo-project" className="mb-1 block text-xs font-medium text-ink-secondary">Project</label>
            <select id="repo-project" className="input-field" value={form.projectKey} onChange={(e) => setForm({ ...form, projectKey: e.target.value })}>
              {data.available.map((p) => (
                <option key={p.key} value={p.key}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="repo-name" className="mb-1 block text-xs font-medium text-ink-secondary">Name</label>
            <input id="repo-name" required maxLength={100} pattern="[A-Za-z0-9_.\-]+" title="Letters, numbers, dots, dashes and underscores" className="input-field font-mono" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="repo-description" className="mb-1 block text-xs font-medium text-ink-secondary">Description (optional)</label>
            <input id="repo-description" maxLength={300} className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.isPrivate} onChange={(e) => setForm({ ...form, isPrivate: e.target.checked })} />
            Private
          </label>
          {!form.isPrivate && <p className="text-xs text-ink-secondary">Everyone on the internet will be able to read this code.</p>}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="btn-secondary" onClick={() => setCreating(false)}>Cancel</button>
            <LoadingButton type="submit" loading={isBusy("create")} className="btn-primary">Create Repository</LoadingButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
