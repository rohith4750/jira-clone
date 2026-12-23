"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, GitPullRequest } from "lucide-react";
import { useCreatePullMutation, useGetComparisonQuery } from "@/frontend/api/services/repo-api";
import { useGetMeQuery } from "@/frontend/api/services/auth-api";
import { DiffView } from "@/frontend/components/repo/DiffView";
import { BranchSelect, CommitRow, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { ReviewerPicker } from "@/frontend/components/repo/Reviewers";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { useAppActions } from "@/frontend/store/hooks";
import { titleFromBranch } from "@/shared/repos";

export default function NewPullPage() {
  const repo = useRepo();
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useAppActions();
  const { data: me } = useGetMeQuery();
  const [createPull] = useCreatePullMutation();
  const { submit, isBusy } = useBusy();
  const [typedTitle, setTypedTitle] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [reviewerIds, setReviewerIds] = useState<string[]>([]);

  const to = params.get("to") || repo.defaultBranch;
  const from = params.get("from") || repo.branches.find((b) => b.name !== to)?.name || "";
  const base = `/repos/${repo.projectKey}/pulls`;
  const canCompare = from !== "" && from !== to;
  const { currentData: changes, error } = useGetComparisonQuery({ key: repo.projectKey, from, to }, { skip: !canCompare });
  const choose = (next: { from: string; to: string }) => router.replace(`${base}/new?${new URLSearchParams(next)}`);

  if (!repo.canReview) {
    return <p className="card p-6 text-sm text-ink-secondary">You can read this repository, but not open pull requests. Ask a project manager to give you a role under Settings → Access.</p>;
  }
  if (repo.branches.length < 2) {
    return (
      <p className="card p-6 text-sm text-ink-secondary">
        A pull request needs a second branch. <Link href={`/repos/${repo.projectKey}/branches`} className="font-semibold underline">Create one</Link> first.
      </p>
    );
  }

  const title = typedTitle ?? (changes?.commits.length === 1 ? changes.commits[0].message.split("\n")[0].slice(0, 250) : titleFromBranch(from));
  const hasChanges = Boolean(changes && changes.totalCommits > 0);

  const handleCreate = async () => {
    const { data: created } = await createPull({ key: repo.projectKey, title, description, from, to, reviewerIds });
    if (!created) return;
    toast(created.warning ?? "Pull request created", created.warning ? "info" : "success");
    router.push(`${base}/${created.number}`);
  };

  return (
    <>
      <h2 className="text-lg font-bold text-ink">New pull request</h2>
      <section aria-label="Branches" className="card flex flex-wrap items-end gap-3 p-4">
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Source</span>
          <BranchSelect label="Source" value={from} onChange={(branch) => choose({ from: branch, to })} />
        </div>
        <ArrowRight size={16} aria-label="into" className="mb-3 text-ink-muted" />
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Destination</span>
          <BranchSelect label="Destination" value={to} onChange={(branch) => choose({ from, to: branch })} />
        </div>
      </section>

      {!canCompare ? (
        <p className="card p-6 text-sm text-ink-secondary">Choose two different branches.</p>
      ) : !changes ? (
        <RepoStatus error={error} />
      ) : !hasChanges ? (
        <div className="card p-6 text-sm text-ink-secondary">
          <p className="mb-3">
            <span className="font-mono text-ink">{from}</span> has nothing that <span className="font-mono text-ink">{to}</span> doesn&apos;t have yet. Push a change to it from your computer, then come back:
          </p>
          <pre className="overflow-x-auto rounded-lg bg-surface-muted p-3 font-mono text-xs">{`git fetch\ngit switch ${from}\n# change your files, then:\ngit add .\ngit commit -m "What you changed"\ngit push`}</pre>
        </div>
      ) : (
        <>
          {changes.openPull !== null ? (
            <p role="status" className="card p-4 text-sm text-ink-secondary">
              These branches already have an open pull request. <Link href={`${base}/${changes.openPull}`} className="font-semibold underline">Open #{changes.openPull}</Link>
            </p>
          ) : (
            <form onSubmit={submit("create", handleCreate)} className="card grid gap-4 p-4 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <div>
                  <label htmlFor="pull-title" className="mb-1 block text-xs font-medium text-ink-secondary">Title</label>
                  <input id="pull-title" required maxLength={250} className="input-field" value={title} onChange={(e) => setTypedTitle(e.target.value)} />
                  <p className="mt-1 text-xs text-ink-secondary">Put a ticket&apos;s key in the title, such as {repo.projectKey}-12, to link it.</p>
                </div>
                <div>
                  <label htmlFor="pull-description" className="mb-1 block text-xs font-medium text-ink-secondary">Description (optional)</label>
                  <textarea id="pull-description" rows={5} maxLength={20000} placeholder="What changed, and why. Markdown works here." className="input-field" value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
              </div>
              <div>
                <h3 className="mb-1 text-xs font-medium text-ink-secondary">Reviewers</h3>
                <ReviewerPicker value={reviewerIds} onChange={setReviewerIds} excludeId={me?.user.id} />
              </div>
              <div className="flex justify-end gap-2 border-t border-border pt-4 lg:col-span-3">
                <Link href={base} className="btn-secondary">Cancel</Link>
                <LoadingButton type="submit" loading={isBusy("create")} disabled={!title.trim()} icon={<GitPullRequest size={14} />} className="btn-primary">Create Pull Request</LoadingButton>
              </div>
            </form>
          )}
          <h3 className="pt-2 text-sm font-bold text-ink">{changes.totalCommits} {changes.totalCommits === 1 ? "commit" : "commits"}</h3>
          <section aria-label="Commits" className="card max-h-72 divide-y divide-border overflow-y-auto">
            {changes.commits.map((commit) => <CommitRow key={commit.sha} commit={commit} projectKey={repo.projectKey} />)}
          </section>
          <h3 className="pt-2 text-sm font-bold text-ink">
            {/* GitHub compares at most 300 files */}
            {changes.files.length >= 300 ? "First 300 changed files" : `${changes.files.length} changed ${changes.files.length === 1 ? "file" : "files"}`}{" "}
            <span className="font-mono text-xs text-ink-muted">
              +{changes.files.reduce((sum, f) => sum + f.additions, 0)} -{changes.files.reduce((sum, f) => sum + f.deletions, 0)}
            </span>
          </h3>
          <DiffView key={`${from}...${to}`} files={changes.files} />
        </>
      )}
    </>
  );
}
