"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, GitMerge, GitPullRequest } from "lucide-react";
import { useCreatePullMutation, useGetComparisonQuery } from "@/frontend/api/services/repo-api";
import { useGetMeQuery } from "@/frontend/api/services/auth-api";
import { BranchRow } from "@/frontend/components/repo/BranchRow";
import { DiffView, FilesHeading, type DiffTarget } from "@/frontend/components/repo/DiffView";
import { FileList } from "@/frontend/components/repo/FileList";
import { MarkdownEditor } from "@/frontend/components/repo/MarkdownEditor";
import { PushGuideButton } from "@/frontend/components/repo/PushGuide";
import { BranchSelect, CommitRow, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { ReviewerPicker } from "@/frontend/components/repo/Reviewers";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { EmptyState, PageHeader, Section } from "@/frontend/components/ui/PageParts";
import { useBranches } from "@/frontend/hooks/useBranches";
import { useBusy } from "@/frontend/hooks/useBusy";
import { useAppActions } from "@/frontend/store/hooks";
import { titleFromBranch } from "@/shared/repos";
import type { CommitItem } from "@/shared/types/repo";
import { plural } from "@/shared/utils";

/** One commit explains itself. For more, a list of what each one did. */
function describeCommits(commits: CommitItem[]): string {
  if (commits.length === 1) return commits[0].message.split("\n").slice(1).join("\n").trim().slice(0, 20_000);
  return commits.slice(0, 50).map((c) => `- ${c.message.split("\n")[0]}`).join("\n");
}

export default function NewPullPage() {
  const repo = useRepo();
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useAppActions();
  const { data: me } = useGetMeQuery();
  const [createPull] = useCreatePullMutation();
  const { submit, isBusy } = useBusy();
  const [typedTitle, setTypedTitle] = useState<string | null>(null);
  const [typedDescription, setTypedDescription] = useState<string | null>(null);
  const [target, setTarget] = useState<DiffTarget | null>(null);
  const [reviewerIds, setReviewerIds] = useState<string[]>([]);

  const { branches, ready, isLoading } = useBranches();
  const to = params.get("to") || repo.defaultBranch;
  const from = params.get("from") || ready.find((b) => b.name !== to)?.name || "";
  const base = `/repos/${repo.projectKey}/pulls`;
  const canCompare = from !== "" && from !== to;
  const { currentData: changes, error } = useGetComparisonQuery({ key: repo.projectKey, from, to }, { skip: !canCompare });
  const choose = (next: { from: string; to: string }) => {
    setTarget(null);
    router.replace(`${base}/new?${new URLSearchParams(next)}`);
  };

  if (!repo.canReview) {
    return <p className="card p-6 text-sm text-ink-secondary">You can read this repository, but not open pull requests. Ask a project manager to give you a role under Settings → Access.</p>;
  }
  // Which branch to suggest isn't known yet
  if (!from && isLoading) return <RepoStatus />;

  const hint = (name: string) => {
    const details = branches.find((b) => b.name === name)?.details;
    if (!details || name === repo.defaultBranch) return null;
    if (details.state === "MERGED") return "Merged";
    return details.ahead ? plural(details.ahead, "new commit") : details.ahead === 0 ? "No changes yet" : null;
  };
  const otherReady = ready.filter((b) => b.name !== from && b.name !== to);

  const title = typedTitle ?? (changes?.commits.length === 1 ? changes.commits[0].message.split("\n")[0].slice(0, 250) : titleFromBranch(from));
  const description = typedDescription ?? describeCommits(changes?.commits ?? []);
  const hasChanges = Boolean(changes && changes.totalCommits > 0);

  const handleCreate = async () => {
    const { data: created } = await createPull({ key: repo.projectKey, title, description, from, to, reviewerIds });
    if (!created) return;
    toast(created.warning ?? "Pull request created", created.warning ? "info" : "success");
    router.push(`${base}/${created.number}`);
  };

  return (
    <>
      <PageHeader title="Create a pull request" description="Ask your team to review pushed code and merge it." actions={<PushGuideButton />} />
      <section aria-label="Branches" className="card grid gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
        <div>
          <span className="field-label">Source branch</span>
          <BranchSelect className="w-full" label="Source branch" hint={hint} value={from} onChange={(branch) => choose({ from: branch, to })} />
        </div>
        <ArrowRight size={18} aria-label="into" className="mb-2.5 hidden text-ink-muted sm:block" />
        <div>
          <span className="field-label">Destination branch</span>
          <BranchSelect className="w-full" label="Destination branch" value={to} onChange={(branch) => choose({ from, to: branch })} />
        </div>
      </section>

      {!from ? (
        <section className="card">
          <EmptyState icon={GitMerge} title={branches.some((b) => b.details) ? "No pushed code is waiting" : "Choose a branch to merge"}>
            {branches.some((b) => b.details) && `Every branch is already in ${repo.defaultBranch} or in review. Push new code to a branch, or choose one above.`}
          </EmptyState>
        </section>
      ) : !canCompare ? (
        <p className="card p-5 text-sm text-ink-secondary">Choose two different branches.</p>
      ) : !changes ? (
        <RepoStatus error={error} />
      ) : !hasChanges ? (
        <section className="card">
          <EmptyState icon={GitMerge} title={`Nothing to merge into ${to}`}>
            Everything in <span className="font-mono text-ink">{from}</span> is already there. Push new code to it, or choose another branch.
          </EmptyState>
        </section>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            {changes.openPull !== null ? (
              <p role="status" className="card p-5 text-sm text-ink-secondary">
                These branches already have an open pull request. <Link href={`${base}/${changes.openPull}`} className="font-semibold underline">Open #{changes.openPull}</Link>
              </p>
            ) : (
              <form onSubmit={submit("create", handleCreate)} className="card space-y-4 p-5">
                <div>
                  <label htmlFor="pull-title" className="field-label">Title</label>
                  <input id="pull-title" required maxLength={250} className="input-field" value={title} onChange={(e) => setTypedTitle(e.target.value)} />
                  <p className="mt-1 text-xs text-ink-secondary">Put a ticket&apos;s key in the title, such as {repo.projectKey}-12, to link it.</p>
                </div>
                <div>
                  <label htmlFor="pull-description" className="field-label">Description (optional)</label>
                  <MarkdownEditor id="pull-description" maxLength={20000} placeholder="What changed, and why." value={description} onChange={setTypedDescription} />
                </div>
                <div>
                  <h3 className="field-label">Reviewers</h3>
                  <ReviewerPicker value={reviewerIds} onChange={setReviewerIds} excludeId={me?.user.id} />
                </div>
                <div className="flex justify-end gap-2 border-t border-border pt-4">
                  <Link href={base} className="btn-secondary">Cancel</Link>
                  <LoadingButton type="submit" loading={isBusy("create")} disabled={!title.trim()} icon={<GitPullRequest size={14} />} className="btn-primary">Create Pull Request</LoadingButton>
                </div>
              </form>
            )}
            <Section title="Commits" count={changes.totalCommits}>
              <div className="max-h-80 divide-y divide-border overflow-y-auto border-t border-border">
                {changes.commits.map((commit) => <CommitRow key={commit.sha} commit={commit} projectKey={repo.projectKey} />)}
              </div>
            </Section>
            <FilesHeading files={changes.files} />
            <DiffView key={`${from}...${to}`} files={changes.files} target={target} />
          </div>
          <FileList key={`${from}...${to}`} files={changes.files} onSelect={(path) => setTarget({ path })} />
        </div>
      )}
      {otherReady.length > 0 && (!canCompare || (changes && !hasChanges)) && (
        <Section title="Pushed and ready" count={otherReady.length} description={`These branches have code that isn't in ${repo.defaultBranch} yet.`}>
          <div className="divide-y divide-border border-t border-border">
            {otherReady.map((b) => <BranchRow key={b.name} branch={b} highlight />)}
          </div>
        </Section>
      )}
    </>
  );
}
