"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { MenuItem } from "@mui/material";
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, FileDiff, GitMerge, MessageSquare, XCircle } from "lucide-react";
import { useActOnPullMutation, useGetPullQuery } from "@/frontend/api/services/repo-api";
import { useGetMeQuery } from "@/frontend/api/services/auth-api";
import { CommentForm, DiffView, type DiffTarget } from "@/frontend/components/repo/DiffView";
import { FileList } from "@/frontend/components/repo/FileList";
import { authorColor, BranchFlow, DiffStat, PullStateBadge, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { ReviewerList, ReviewerPicker } from "@/frontend/components/repo/Reviewers";
import { GithubHtml, TicketText } from "@/frontend/components/repo/RepoText";
import { Avatar } from "@/frontend/components/ui/Badges";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { SelectField } from "@/frontend/components/ui/PageParts";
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
  const [tab, setTab] = useState<"conversation" | "files">("conversation");
  const [target, setTarget] = useState<DiffTarget | null>(null);
  if (!pr) return <RepoStatus error={error} />;

  /** False if it failed; the error shows as a toast */
  const send = async (action: PullAction) => (await act({ key: repo.projectKey, number: pr.number, ...action })).data ?? false;
  const isOpen = pr.state === "OPEN" || pr.state === "DRAFT";

  const tabs = [
    { id: "conversation" as const, label: "Conversation", icon: MessageSquare, count: pr.activity.length },
    { id: "files" as const, label: "Files changed", icon: FileDiff, count: pr.changedFiles },
  ];

  return (
    <>
      <header className="space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          <h2 className="min-w-0 flex-1 basis-full break-words text-2xl sm:basis-0 font-bold leading-8 text-ink">
            <TicketText>{pr.title}</TicketText> <span className="font-normal text-ink-muted">#{pr.number}</span>
          </h2>
          <a href={pr.url} target="_blank" rel="noreferrer" className="btn-secondary"><ExternalLink size={14} /> Open on GitHub</a>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-ink-muted">
          <PullStateBadge state={pr.state} />
          <span><strong className="font-semibold text-ink">{pr.author}</strong> opened this {formatRelativeTime(pr.createdAt)}</span>
          <BranchFlow from={pr.branch} to={pr.base} />
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Pull request" className="segmented">
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)} className="segmented-item">
              <Icon size={15} /> {label} <span className="count">{count}</span>
            </button>
          ))}
        </div>
        <DiffStat additions={pr.additions} deletions={pr.deletions} />
      </div>

      {/* Both stay on the page, so switching keeps a half-written comment */}
      <div id="panel-conversation" role="tabpanel" aria-labelledby="tab-conversation" className={cn("grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]", tab !== "conversation" && "hidden")}>
        <div className={cn("min-w-0 space-y-5", !isOpen && "lg:col-span-2")}>
          <section aria-label="Description" className="card p-5">
            {pr.html ? <GithubHtml html={pr.html} /> : <p className="text-sm text-ink-muted">No description.</p>}
          </section>

          <section aria-label="Conversation" className="space-y-4">
            {pr.activity.map((a) => {
              const { text, icon: Icon, style } = ACTIVITY[a.kind];
              return (
                <article key={a.id} className="flex gap-3">
                  <Avatar name={a.author} color={authorColor(a.author)} size="md" />
                  <div className="card min-w-0 flex-1 overflow-hidden">
                    <p className={cn("flex items-center gap-1.5 px-4 py-2.5 text-[13px] text-ink-muted", a.html && "border-b border-border bg-surface-muted/50")}>
                      <Icon size={15} className={cn("shrink-0", style)} />
                      <span className="min-w-0 truncate"><strong className="font-semibold text-ink">{a.author}</strong> {text}</span>
                      <span className="ml-auto shrink-0 text-xs">{formatRelativeTime(a.date)}</span>
                    </p>
                    {a.html && <GithubHtml className="px-4 py-3" html={a.html} />}
                  </div>
                </article>
              );
            })}
            {pr.activity.length === 0 && <p className="py-2 text-center text-[13px] text-ink-muted">No comments yet.</p>}
          </section>

          {repo.canReview && (
            <section aria-label="Add a comment" className="card p-4">
              <CommentForm label="Write a comment" onSave={async (body) => Boolean(await send({ action: "comment", body }))} />
            </section>
          )}
        </div>
        {isOpen && <ReviewPanel pr={pr} send={send} toast={toast} />}
      </div>

      <div id="panel-files" role="tabpanel" aria-labelledby="tab-files" className={cn("space-y-4", tab !== "files" && "hidden")}>
        {pr.files.length < pr.changedFiles && <p className="text-[13px] text-ink-muted">Showing the first {pr.files.length} files. See the rest on GitHub.</p>}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <DiffView
            files={pr.files}
            comments={pr.lineComments}
            onComment={repo.canReview && isOpen ? async (c) => Boolean(await send({ action: "line-comment", sha: pr.headSha, ...c })) : undefined}
            target={target}
          />
          <FileList files={pr.files} onSelect={(path) => setTarget({ path })} />
        </div>
      </div>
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
  const confirm = useConfirm();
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
  const askToMerge = async () => {
    const confirmed = await confirm({
      title: `Merge pull request #${pr.number}?`,
      description: <>This changes the code in <strong className="text-ink">{pr.base}</strong>.</>,
      details: (
        <div className="space-y-3 text-[13px]">
          <dl className="divide-y divide-border rounded-[10px] border border-border bg-surface px-3.5">
            <SummaryRow label="Branches"><BranchFlow from={pr.branch} to={pr.base} /></SummaryRow>
            <SummaryRow label="Changes">{pr.changedFiles} {pr.changedFiles === 1 ? "file" : "files"} <DiffStat additions={pr.additions} deletions={pr.deletions} /></SummaryRow>
            <SummaryRow label="Method">{METHODS[method]}</SummaryRow>
            {tickets.length > 0 && <SummaryRow label="Moves to Done">{tickets.join(", ")}</SummaryRow>}
          </dl>
          {waiting.length > 0 && (
            <p className="tone-amber flex gap-2 rounded-[10px] px-3.5 py-2.5">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" /> Not approved yet by {waiting.join(", ")}.
            </p>
          )}
        </div>
      ),
      confirmLabel: "Merge pull request",
      icon: GitMerge,
    });
    if (confirmed) await run("merge", merge);
  };
  const merge = async () => {
    const result = await send({ action: "merge", sha: pr.headSha, method });
    if (!result) return;
    const moved = result.moves.filter((m) => m.movedTo).map((m) => `${m.key} moved to ${m.movedTo}`);
    const stayed = result.moves.filter((m) => m.reason).map((m) => `${m.key} stayed: ${m.reason}`);
    toast(["Merged", ...moved, ...stayed].join(". "), stayed.length > 0 ? "info" : "success");
  };

  const status =
    pr.state === "DRAFT" ? { title: "Still a draft", text: "Mark it ready on GitHub to merge it.", tone: "tone-gray", icon: Clock }
    : pr.mergeable === false ? { title: "Has conflicts", text: `Fix the conflicts with ${pr.base} first.`, tone: "tone-red", icon: XCircle }
    : pr.blocked ? { title: "Not ready to merge", text: "GitHub's branch rules, such as checks or approvals, aren't met yet.", tone: "tone-amber", icon: AlertTriangle }
    : pr.mergeable === null ? { title: "Checking", text: "GitHub is checking whether it can merge.", tone: "tone-gray", icon: Clock }
    : { title: "Ready to merge", text: `No conflicts with ${pr.base}.`, tone: "tone-green", icon: CheckCircle2 };
  const StatusIcon = status.icon;
  const myAnswer = pr.reviewers.find((r) => r.user.id === me?.user.id && !r.isOutdated)?.status;
  return (
    <aside aria-label="Review" className="card overflow-hidden text-[13px] lg:sticky lg:top-5">
      <div className={cn("flex gap-3 px-5 py-4", status.tone)}>
        <StatusIcon size={20} className="mt-px shrink-0" />
        <div>
          <h3 className="text-sm font-bold">{status.title}</h3>
          <p className="mt-0.5 text-xs">{status.text}</p>
        </div>
      </div>

      <section className="space-y-3 border-b border-border px-5 py-4">
        <div className="flex h-7 items-center justify-between">
          <h4 className="text-[13px] font-bold text-ink">Reviewers</h4>
          {repo.canReview && !editing && (
            <button type="button" className="btn-ghost -mr-2.5 !h-7 text-xs" onClick={() => setEditing(pr.reviewers.map((r) => r.user.id))}>Change</button>
          )}
        </div>
        {editing ? (
          <>
            <ReviewerPicker value={editing} onChange={setEditing} excludeId={pr.isMine ? me?.user.id : undefined} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <LoadingButton loading={isBusy("reviewers")} onClick={() => run("reviewers", saveReviewers)} className="btn-primary">Save</LoadingButton>
            </div>
          </>
        ) : (
          <ReviewerList reviewers={pr.reviewers} />
        )}
        {repo.canReview && pr.isMine && <p className="text-xs text-ink-muted">You opened this, so someone else has to approve it.</p>}
        {repo.canReview && !pr.isMine && (
          <div className="grid gap-2">
            {myAnswer !== "APPROVED" && (
              <LoadingButton loading={isBusy("approve")} icon={<CheckCircle2 size={15} />} onClick={() => run("approve", approve)} className="btn-secondary">
                Approve
              </LoadingButton>
            )}
            {myAnswer !== "CHANGES_REQUESTED" && (
              <LoadingButton loading={isBusy("changes")} icon={<XCircle size={15} />} onClick={() => run("changes", requestChanges)} className="btn-secondary">
                Ask for changes
              </LoadingButton>
            )}
          </div>
        )}
      </section>

      {repo.canMerge && (
        <section className="space-y-3 px-5 py-4">
          <SelectField label="Merge method" value={method} onChange={(value) => setMethod(value as MergeMethod)}>
            {repo.mergeMethods.map((m) => (
              <MenuItem key={m} value={m}>{METHODS[m]}</MenuItem>
            ))}
          </SelectField>
          {tickets.length > 0 && (
            <p className="text-xs text-ink-secondary">Merging moves <TicketText>{tickets.join(", ")}</TicketText> to Done.</p>
          )}
          <LoadingButton
            loading={isBusy("merge")}
            icon={<GitMerge size={16} />}
            disabled={pr.state === "DRAFT" || pr.mergeable === false}
            onClick={askToMerge}
            className="btn-primary !h-10 w-full"
          >
            Merge pull request
          </LoadingButton>
        </section>
      )}
      {!repo.canReview && !repo.canMerge && <p className="px-5 py-4 text-xs text-ink-muted">You can read this pull request, but not review it.</p>}
    </aside>
  );
}

function SummaryRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-ink-muted">{label}</dt>
      <dd className="flex min-w-0 flex-wrap items-center justify-end gap-2 text-right font-medium text-ink">{children}</dd>
    </div>
  );
}
