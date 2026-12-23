"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowRight, CheckCircle2, ExternalLink, GitMerge, MessageSquare, XCircle } from "lucide-react";
import { useActOnPullMutation, useGetPullQuery } from "@/frontend/api/services/repo-api";
import { useGetMeQuery } from "@/frontend/api/services/auth-api";
import { CommentForm, DiffView } from "@/frontend/components/repo/DiffView";
import { PullStateBadge, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { ReviewerList, ReviewerPicker } from "@/frontend/components/repo/Reviewers";
import { GithubHtml, TicketText } from "@/frontend/components/repo/RepoText";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { useAppActions } from "@/frontend/store/hooks";
import { pullRequestKeys } from "@/shared/repos";
import type { MergeMethod, PullAction, PullActivity, PullDTO } from "@/shared/types/repo";
import { cn, formatRelativeTime } from "@/shared/utils";

const METHODS: Record<MergeMethod, string> = { merge: "Merge commit", squash: "Squash into one commit", rebase: "Rebase" };
const ACTIVITY: Record<PullActivity["kind"], { text: string; icon: typeof MessageSquare; style: string }> = {
  COMMENTED: { text: "commented", icon: MessageSquare, style: "text-ink-muted" },
  APPROVED: { text: "approved", icon: CheckCircle2, style: "text-emerald-600 dark:text-emerald-400" },
  CHANGES_REQUESTED: { text: "asked for changes", icon: XCircle, style: "text-red-600 dark:text-red-400" },
  DISMISSED: { text: "left a review that was dismissed", icon: MessageSquare, style: "text-ink-muted" },
};

export default function PullPage() {
  const repo = useRepo();
  const { number } = useParams<{ number: string }>();
  const { currentData: pr, error } = useGetPullQuery({ key: repo.projectKey, number });
  const [act] = useActOnPullMutation();
  const { toast } = useAppActions();
  if (!pr) return <RepoStatus error={error} />;

  /** False if it failed; the error shows as a toast */
  const send = async (action: PullAction) => (await act({ key: repo.projectKey, number: pr.number, ...action })).data ?? false;
  const isOpen = pr.state === "OPEN" || pr.state === "DRAFT";

  return (
    <>
      <section className="card p-4">
        <div className="flex flex-wrap items-start gap-3">
          <h2 className="min-w-0 flex-1 text-lg font-bold text-ink">
            <TicketText>{pr.title}</TicketText> <span className="font-normal text-ink-muted">#{pr.number}</span>
          </h2>
          <PullStateBadge state={pr.state} />
          <a href={pr.url} target="_blank" rel="noreferrer" className="btn-ghost text-xs"><ExternalLink size={13} /> GitHub</a>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
          {pr.author} · {formatRelativeTime(pr.createdAt)} · <span className="font-mono">{pr.branch}</span> <ArrowRight size={11} /> <span className="font-mono">{pr.base}</span>
        </p>
        {pr.html ? <GithubHtml className="mt-4" html={pr.html} /> : <p className="mt-4 text-sm text-ink-muted">No description.</p>}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-label="Conversation" className="card space-y-4 p-4 lg:col-span-2">
          <h3 className="text-sm font-bold text-ink">Conversation</h3>
          {pr.activity.length === 0 && <p className="text-xs text-ink-muted">No comments yet.</p>}
          {pr.activity.map((a) => {
            const { text, icon: Icon, style } = ACTIVITY[a.kind];
            return (
              <div key={a.id} className="flex gap-3 text-[13px]">
                <Icon size={16} className={cn("mt-0.5 shrink-0", style)} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-ink-muted"><strong className="text-ink">{a.author}</strong> {text} {formatRelativeTime(a.date)}</p>
                  {a.html && <GithubHtml className="mt-1" html={a.html} />}
                </div>
              </div>
            );
          })}
          {repo.canReview && (
            <CommentForm label="Write a comment" onSave={async (body) => Boolean(await send({ action: "comment", body }))} />
          )}
        </section>
        {isOpen && <ReviewPanel pr={pr} send={send} toast={toast} />}
      </div>

      <h3 className="pt-2 text-sm font-bold text-ink">
        {pr.changedFiles} changed {pr.changedFiles === 1 ? "file" : "files"}{" "}
        <span className="font-mono text-xs text-ink-muted">+{pr.additions} -{pr.deletions}</span>
      </h3>
      {pr.files.length < pr.changedFiles && <p className="text-xs text-ink-muted">Showing the first {pr.files.length}. See the rest on GitHub.</p>}
      <DiffView
        files={pr.files}
        comments={pr.lineComments}
        onComment={repo.canReview && isOpen ? async (c) => Boolean(await send({ action: "line-comment", sha: pr.headSha, ...c })) : undefined}
      />
    </>
  );
}

function ReviewPanel({
  pr,
  send,
  toast,
}: {
  pr: PullDTO;
  send: (action: PullAction) => Promise<false | { moves: Array<{ key: string; movedTo: string | null; reason: string | null }> }>;
  toast: ReturnType<typeof useAppActions>["toast"];
}) {
  const repo = useRepo();
  const { data: me } = useGetMeQuery();
  const { run, isBusy } = useBusy();
  /** Who is ticked while the reviewers are being changed */
  const [editing, setEditing] = useState<string[] | null>(null);
  const [method, setMethod] = useState<MergeMethod>(repo.mergeMethods[0] ?? "merge");
  const tickets = pr.base === repo.defaultBranch ? pullRequestKeys(pr).filter((key) => key.startsWith(`${repo.projectKey}-`)) : [];

  const approve = async () => {
    if (await send({ action: "approve", sha: pr.headSha })) toast("Pull request approved");
  };
  const requestChanges = async () => {
    if (await send({ action: "request-changes", sha: pr.headSha })) toast("You asked for changes");
  };
  const saveReviewers = async () => {
    if (editing && (await send({ action: "set-reviewers", userIds: editing }))) setEditing(null);
  };
  const waiting = pr.reviewers.filter((r) => r.status !== "APPROVED" || r.isOutdated).map((r) => r.user.name);
  const merge = async () => {
    const warning = waiting.length > 0 ? `Not approved yet by ${waiting.join(", ")}.\n\n` : "";
    if (!confirm(`${warning}Merge #${pr.number} into ${pr.base}? This changes the code in ${pr.base}.`)) return;
    const result = await send({ action: "merge", sha: pr.headSha, method });
    if (!result) return;
    const moved = result.moves.filter((m) => m.movedTo).map((m) => `${m.key} moved to ${m.movedTo}`);
    const stayed = result.moves.filter((m) => m.reason).map((m) => `${m.key} stayed: ${m.reason}`);
    toast(["Merged", ...moved, ...stayed].join(". "), stayed.length > 0 ? "info" : "success");
  };

  const status =
    pr.state === "DRAFT" ? "This is a draft. Mark it ready on GitHub to merge it."
    : pr.mergeable === false ? "It conflicts with the main code. Fix the conflicts first."
    : pr.blocked ? "GitHub's branch rules, such as checks or approvals, aren't met yet."
    : pr.mergeable === null ? "GitHub is checking whether it can merge."
    : "No conflicts.";
  return (
    <section aria-label="Review" className="card h-fit space-y-3 p-4 text-[13px]">
      <h3 className="text-sm font-bold text-ink">Review</h3>
      <p className="text-xs text-ink-secondary">{status}</p>
      {tickets.length > 0 && (
        <p className="text-xs text-ink-secondary">Merging moves <TicketText>{tickets.join(", ")}</TicketText> to Done.</p>
      )}
      <div className="space-y-2 border-y border-border py-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-ink">Reviewers</h4>
          {repo.canReview && !editing && (
            <button type="button" className="btn-ghost text-xs" onClick={() => setEditing(pr.reviewers.map((r) => r.user.id))}>Change</button>
          )}
        </div>
        {editing ? (
          <>
            <ReviewerPicker value={editing} onChange={setEditing} excludeId={pr.isMine ? me?.user.id : undefined} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={() => setEditing(null)}>Cancel</button>
              <LoadingButton loading={isBusy("reviewers")} onClick={() => run("reviewers", saveReviewers)} className="btn-primary text-xs">Save</LoadingButton>
            </div>
          </>
        ) : (
          <ReviewerList reviewers={pr.reviewers} />
        )}
      </div>
      {repo.canReview && pr.isMine && <p className="text-xs text-ink-muted">You opened this, so someone else has to approve it.</p>}
      {repo.canReview && !pr.isMine && (
        <LoadingButton type="button" loading={isBusy("approve")} onClick={() => run("approve", approve)} className="btn-secondary w-full text-xs">
          <CheckCircle2 size={14} /> Approve
        </LoadingButton>
      )}
      {repo.canReview && !pr.isMine && (
        <LoadingButton type="button" loading={isBusy("changes")} onClick={() => run("changes", requestChanges)} className="btn-secondary w-full text-xs">
          <XCircle size={14} /> Ask for changes
        </LoadingButton>
      )}
      {repo.canMerge && (
        <>
          <select aria-label="How to merge" className="input-field text-xs" value={method} onChange={(e) => setMethod(e.target.value as MergeMethod)}>
            {repo.mergeMethods.map((m) => (
              <option key={m} value={m}>{METHODS[m]}</option>
            ))}
          </select>
          <LoadingButton
            type="button"
            loading={isBusy("merge")}
            disabled={pr.state === "DRAFT" || pr.mergeable === false}
            onClick={() => run("merge", merge)}
            className="btn-primary w-full text-xs"
          >
            <GitMerge size={14} /> Merge
          </LoadingButton>
        </>
      )}
      {!repo.canReview && !repo.canMerge && <p className="text-xs text-ink-muted">You can read this pull request, but not review it.</p>}
    </section>
  );
}
