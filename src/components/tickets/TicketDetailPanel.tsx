"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Box, MenuItem, TextField, Typography } from "@mui/material";
import type { TicketPriority, TicketType } from "@prisma/client";
import {
  AlertOctagon,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  History,
  Link2,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { skipToken } from "@reduxjs/toolkit/query";
import { isNotFound } from "@/api/errors";
import { useGetProjectQuery } from "@/api/services/projects-api";
import {
  useAddAttachmentMutation,
  useAddCommentMutation,
  useAddGithubLinkMutation,
  useAddLinkMutation,
  useAddWorklogMutation,
  useCreateTicketMutation,
  useDeleteAttachmentMutation,
  useDeleteLinkMutation,
  useDeleteTicketMutation,
  useGetReactionsQuery,
  useGetTicketQuery,
  useGetTicketsQuery,
  useGetWatchQuery,
  useGetWorklogsQuery,
  useToggleReactionMutation,
  useToggleWatchMutation,
  useUpdateTicketMutation,
} from "@/api/services/tickets-api";
import { useGetUsersQuery } from "@/api/services/workspace-api";
import { useAppActions, useCurrentUser } from "@/store/hooks";
import {
  Avatar,
  AvatarStack,
  BlockedBadge,
  PriorityIcon,
  SlaBadge,
  StatusPill,
  TypeIcon,
} from "@/components/ui/Badges";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { useBusy } from "@/hooks/useBusy";
import { formatDuration } from "@/lib/sla";
import { MultiAssigneeSelect } from "@/components/tickets/MultiAssigneeSelect";
import { LabelSelect } from "@/components/tickets/LabelSelect";
import { PyDatePicker } from "@/components/ui/PyDatePicker";
import { LINK_TYPE_META, STORY_POINT_OPTIONS } from "@/lib/constants";
import { cn, formatFileSize, formatRelativeTime, formatShortDate } from "@/lib/utils";
import type { SafeUser, TicketDetailDTO } from "@/types";

export function TicketDetailPanel({
  ticketKey,
  mode = "drawer",
  onClose,
  maximized = false,
  onToggleMaximize,
}: {
  ticketKey: string;
  mode?: "drawer" | "page";
  onClose?: () => void;
  maximized?: boolean;
  onToggleMaximize?: () => void;
}) {
  const { user } = useCurrentUser();
  const { toast, openTicket } = useAppActions();
  const { run, submit, isBusy } = useBusy();

  const { currentData, isFetching, error: loadError } = useGetTicketQuery(ticketKey);
  // A failed background refresh keeps the ticket on screen, unless it is gone
  const ticket = isNotFound(loadError) ? null : currentData ?? null;
  const loading = isFetching && !currentData;

  const projectKey = ticket?.project?.key;
  const { currentData: project } = useGetProjectQuery(projectKey ?? skipToken);
  const statuses = project?.statuses ?? [];
  const sprints = project?.sprints ?? [];
  const releases = project?.releases ?? [];
  const labels = project?.labels ?? [];
  const { currentData: epics = [] } = useGetTicketsQuery(projectKey ? { projectKey, type: "EPIC" } : skipToken);
  const { data: users = [] } = useGetUsersQuery();
  const { currentData: watch } = useGetWatchQuery(ticketKey);
  const { currentData: worklogs } = useGetWorklogsQuery(ticketKey);
  const { currentData: reactions = [] } = useGetReactionsQuery(ticketKey);
  const watching = watch?.watching ?? false;
  const watcherCount = watch?.watchers?.length ?? 0;
  const workLogs = worklogs?.workLogs ?? [];
  const totalMinutes = worklogs?.totalMinutes ?? 0;

  const [updateTicket] = useUpdateTicketMutation();
  const [pendingSaves, setPendingSaves] = useState(0);
  const [createTicket] = useCreateTicketMutation();
  const [deleteTicket] = useDeleteTicketMutation();
  const [addLink] = useAddLinkMutation();
  const [deleteLink] = useDeleteLinkMutation();
  const [addGithubLink] = useAddGithubLinkMutation();
  const [addComment, { isLoading: postingComment }] = useAddCommentMutation();
  const [addAttachment, { isLoading: uploading }] = useAddAttachmentMutation();
  const [deleteAttachment] = useDeleteAttachmentMutation();
  const [toggleWatch] = useToggleWatchMutation();
  const [addWorklog] = useAddWorklogMutation();
  const [toggleReaction] = useToggleReactionMutation();

  // Inline edits
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState("");

  // Subtasks
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtaskAssigneeIds, setSubtaskAssigneeIds] = useState<string[]>([]);
  const [subtaskLabelIds, setSubtaskLabelIds] = useState<string[]>([]);

  // Links
  const [addingLink, setAddingLink] = useState(false);
  const [linkType, setLinkType] = useState<"BLOCKS" | "DUPLICATES" | "RELATES_TO">("BLOCKS");
  const [linkTargetKey, setLinkTargetKey] = useState("");

  // GitHub link
  const [addingGithub, setAddingGithub] = useState(false);
  const [ghKind, setGhKind] = useState<"PR" | "COMMIT">("PR");
  const [ghId, setGhId] = useState("");
  const [ghTitle, setGhTitle] = useState("");
  const [ghUrl, setGhUrl] = useState("");
  const [ghBranch, setGhBranch] = useState("");

  // Comments + @mention autocomplete
  const [activeTab, setActiveTab] = useState<"comments" | "history">("comments");
  const [commentDraft, setCommentDraft] = useState("");
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  // Attachments
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Time tracking
  const [logHours, setLogHours] = useState("");
  const [logNote, setLogNote] = useState("");

  const canEdit = user && user.role !== "VIEWER";
  const canDelete = user && (user.role === "ADMIN" || user.role === "MANAGER");

  // Keep drafts in sync, without overwriting text that is being edited
  useEffect(() => {
    if (ticket && !editingTitle) setTitleDraft(ticket.title);
  }, [ticket, editingTitle]);
  useEffect(() => {
    if (ticket && !editingDesc) setDescDraft(ticket.description || "");
  }, [ticket, editingDesc]);

  async function patchTicket(patch: Record<string, unknown>, successMsg?: string): Promise<boolean> {
    if (!ticket) return false;
    setPendingSaves((n) => n + 1);
    const { error } = await updateTicket({ key: ticket.key, patch });
    setPendingSaves((n) => n - 1);
    if (error) return false;
    if (successMsg) toast(successMsg);
    return true;
  }

  async function handleSaveTitle() {
    setEditingTitle(false);
    if (!ticket || titleDraft.trim() === ticket.title || titleDraft.trim().length < 2) {
      setTitleDraft(ticket?.title || "");
      return;
    }
    await patchTicket({ title: titleDraft.trim() }, "Title updated");
  }

  async function handleSaveDesc() {
    if (!ticket || descDraft === ticket.description) {
      setEditingDesc(false);
      return;
    }
    // Stay in edit mode if the save fails, so the text is not lost
    if (await patchTicket({ description: descDraft }, "Description saved")) setEditingDesc(false);
  }

  async function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || !subtaskTitle.trim()) return;
    const { error } = await createTicket({
      projectId: ticket.projectId,
      parentId: ticket.id,
      type: "SUBTASK",
      priority: ticket.priority,
      title: subtaskTitle.trim(),
      assigneeIds: subtaskAssigneeIds,
      labelIds: subtaskLabelIds,
    });
    if (error) return;
    setSubtaskTitle("");
    setSubtaskAssigneeIds([]);
    setSubtaskLabelIds([]);
    setAddingSubtask(false);
    toast("Subtask added");
  }

  async function toggleSubtaskDone(sub: TicketDetailDTO["subtasks"][number]) {
    const doneStatus = statuses.find((s) => s.category === "DONE");
    const todoStatus = statuses.find((s) => s.category === "TODO") || statuses[0];
    if (!doneStatus || !todoStatus) return;
    const targetStatusId = sub.status.category === "DONE" ? todoStatus.id : doneStatus.id;
    await updateTicket({ key: sub.key, patch: { statusId: targetStatusId } });
  }

  async function handleAddLink(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || !linkTargetKey.trim()) return;
    const { error } = await addLink({
      key: ticket.key,
      targetTicketKey: linkTargetKey.trim().toUpperCase(),
      type: linkType,
    });
    if (error) return;
    setLinkTargetKey("");
    setAddingLink(false);
    toast("Ticket link created");
  }

  async function handleDeleteLink(id: string) {
    if (!ticket) return;
    const { error } = await deleteLink({ key: ticket.key, id });
    if (!error) toast("Link removed");
  }

  async function handleAddGithub(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || !ghId.trim() || !ghTitle.trim() || !ghUrl.trim()) return;
    const { error } = await addGithubLink({
      key: ticket.key,
      kind: ghKind,
      externalId: ghId.trim(),
      title: ghTitle.trim(),
      url: ghUrl.trim(),
      branch: ghBranch.trim() || undefined,
      author: user?.name || "developer",
      status: ghKind === "PR" ? "OPEN" : "COMMITTED",
    });
    if (error) return;
    setGhId("");
    setGhTitle("");
    setGhUrl("");
    setGhBranch("");
    setAddingGithub(false);
    toast("GitHub item linked");
  }

  function handleCommentChange(value: string) {
    setCommentDraft(value);
    const match = value.match(/(?:^|\s)@([a-zA-Z0-9._-]*)$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  }

  function insertMention(u: SafeUser) {
    const handle = u.name.split(" ")[0].toLowerCase();
    setCommentDraft((prev) => prev.replace(/@([a-zA-Z0-9._-]*)$/, `@${handle} `));
    setMentionQuery(null);
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || !commentDraft.trim()) return;
    const { error } = await addComment({ key: ticket.key, body: commentDraft.trim() });
    if (error) return;
    setCommentDraft("");
    setMentionQuery(null);
    toast("Comment posted");
  }

  async function handleFileUpload(file: File | undefined) {
    if (!ticket || !file) return;
    const { error } = await addAttachment({ key: ticket.key, file });
    if (!error) toast(`Uploaded ${file.name}`);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleDeleteAttachment(id: string) {
    const { error } = await deleteAttachment(id);
    if (!error) toast("Attachment removed");
  }

  async function handleToggleWatch() {
    if (!ticket) return;
    const { data } = await toggleWatch(ticket.key);
    if (data) toast(data.watching ? `Watching ${ticket.key}` : `Unwatched ${ticket.key}`, "info");
  }

  async function handleLogWork(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    const hrs = Number(logHours);
    if (!hrs || hrs <= 0) return;
    const { error } = await addWorklog({ key: ticket.key, hours: hrs, description: logNote });
    if (error) return;
    setLogHours("");
    setLogNote("");
    toast(`Logged ${hrs}h on ${ticket.key}`);
  }

  async function handleToggleReaction(commentId: string, emoji: string) {
    if (!ticket) return;
    await toggleReaction({ key: ticket.key, commentId, emoji });
  }

  async function handleCommentPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items || !canEdit) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          toast("Uploading pasted screenshot…", "info");
          await handleFileUpload(file);
        }
      }
    }
  }

  async function handleDeleteTicket() {
    if (!ticket || !confirm(`Permanently delete ${ticket.key}?`)) return;
    const { error } = await deleteTicket(ticket.key);
    if (error) return;
    toast(`Deleted ${ticket.key}`);
    onClose?.();
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-[400px] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-base font-semibold text-ink">
          {!loadError || isNotFound(loadError) ? "Ticket not found" : "Ticket couldn't be loaded"}
        </p>
        <p className="text-sm text-ink-muted">
          {!loadError || isNotFound(loadError)
            ? "It may have been deleted or moved."
            : "Check your connection and try again."}
        </p>
        {onClose && (
          <button type="button" onClick={onClose} className="btn-secondary">
            Close
          </button>
        )}
      </div>
    );
  }

  const mentionMatches =
    mentionQuery !== null
      ? users.filter(
          (u) =>
            u.name.toLowerCase().includes(mentionQuery) ||
            u.email.toLowerCase().includes(mentionQuery)
        ).slice(0, 5)
      : [];

  const subtaskTotal = ticket.subtasks.length;
  const subtaskDone = ticket.subtasks.filter((s) => s.status.category === "DONE").length;
  const subtaskPct = subtaskTotal > 0 ? Math.round((subtaskDone / subtaskTotal) * 100) : 0;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top Action Header */}
      <div className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface-elevated px-5 py-3">
        <div className="flex items-center gap-2 min-w-0">
          {ticket.project && (
            <Link
              href={`/projects/${ticket.project.key}/board`}
              className="flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: ticket.project.color }}
              />
              {ticket.project.key}
            </Link>
          )}
          <span className="text-ink-muted">/</span>
          {ticket.parent && (
            <>
              <button
                type="button"
                onClick={() => (mode === "drawer" ? openTicket(ticket.parent!.key) : null)}
                className="font-mono text-xs text-ink-muted hover:text-brand-600"
              >
                {ticket.parent.key}
              </button>
              <span className="text-ink-muted">/</span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink">
            <TypeIcon type={ticket.type} size={14} />
            {ticket.key}
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(ticket.key);
              toast(`Copied ${ticket.key}`, "info");
            }}
            className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
            title="Copy ticket key"
          >
            <Copy size={13} />
          </button>
          {ticket.isBlocked && <BlockedBadge blockers={ticket.blockers} />}
          <SlaBadge
            priority={ticket.priority}
            createdAt={ticket.createdAt}
            resolvedAt={ticket.resolvedAt}
            isDone={ticket.status.category === "DONE"}
          />
        </div>

        <div className="flex items-center gap-1.5">
          {pendingSaves > 0 && (
            <span role="status" className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <Loader2 size={12} className="animate-spin" /> Saving…
            </span>
          )}
          <button
            type="button"
            onClick={handleToggleWatch}
            className={cn(
              "inline-flex h-8 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-semibold transition",
              watching
                ? "border-[#1a6fbe] bg-[#eaf3fb] text-[#0e5aa0] dark:bg-[#0a3a66] dark:text-[#cfe3f6]"
                : "border-border text-ink-muted hover:bg-surface-muted hover:text-ink"
            )}
            title={watching ? "Stop watching ticket" : "Watch ticket for updates"}
          >
            {watching ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>{watcherCount}</span>
          </button>
          {mode === "drawer" && onToggleMaximize && (
            <button
              type="button"
              onClick={onToggleMaximize}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
              title={maximized ? "Restore side drawer" : "Expand to full screen"}
              aria-label={maximized ? "Restore side drawer" : "Expand to full screen"}
            >
              {maximized ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          )}
          {mode === "drawer" && (
            <Link
              href={`/tickets/${ticket.key}`}
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
              title="Open full page"
            >
              <ExternalLink size={16} />
            </Link>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={handleDeleteTicket}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
              title="Delete ticket"
            >
              <Trash2 size={16} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
              aria-label="Close ticket drawer"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Main Split Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-full">
          {/* Left 8 cols: Title, Description, Subtasks, Links, Attachments, GitHub, Comments/History */}
          <div className="lg:col-span-8 space-y-6 p-5 lg:p-6 lg:border-r lg:border-border">
            {/* Blocked Warning Banner */}
            {ticket.isBlocked && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                <AlertOctagon size={18} className="mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold">This ticket is currently blocked</p>
                  <p className="mt-0.5">
                    Waiting on:{" "}
                    {ticket.blockers.map((b, i) => (
                      <React.Fragment key={b.id}>
                        {i > 0 && ", "}
                        <button
                          type="button"
                          onClick={() => openTicket(b.key)}
                          className="font-mono font-semibold underline hover:text-red-700"
                        >
                          {b.key}
                        </button>{" "}
                        <span className="opacity-80">({b.statusName})</span>
                      </React.Fragment>
                    ))}
                  </p>
                </div>
              </div>
            )}

            {/* Title */}
            <div>
              {editingTitle && canEdit ? (
                <div className="flex items-center gap-2">
                  <input
                    autoFocus
                    className="input-field text-lg font-bold"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onBlur={handleSaveTitle}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveTitle();
                      if (e.key === "Escape") {
                        setTitleDraft(ticket.title);
                        setEditingTitle(false);
                      }
                    }}
                  />
                </div>
              ) : (
                <h1
                  onClick={() => canEdit && setEditingTitle(true)}
                  className={cn(
                    "text-xl font-bold leading-snug tracking-tight text-ink",
                    canEdit && "cursor-text rounded-md px-1 -mx-1 hover:bg-surface-muted/70"
                  )}
                >
                  {ticket.title}
                </h1>
              )}
            </div>

            {/* Description */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Description
                </h3>
                {canEdit && !editingDesc && (
                  <button
                    type="button"
                    onClick={() => setEditingDesc(true)}
                    className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Edit
                  </button>
                )}
              </div>
              {editingDesc && canEdit ? (
                <div className="space-y-2">
                  <textarea
                    rows={5}
                    autoFocus
                    className="input-field resize-y"
                    value={descDraft}
                    onChange={(e) => setDescDraft(e.target.value)}
                  />
                  <div className="flex items-center gap-2">
                    <LoadingButton loading={isBusy("description")} onClick={() => run("description", handleSaveDesc)} className="btn-primary py-1.5 text-xs">
                      Save
                    </LoadingButton>
                    <button
                      type="button"
                      onClick={() => {
                        setDescDraft(ticket.description);
                        setEditingDesc(false);
                      }}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => canEdit && setEditingDesc(true)}
                  className={cn(
                    "rounded-lg border border-transparent p-2 -mx-2 text-sm leading-relaxed text-ink-secondary whitespace-pre-wrap",
                    canEdit && "cursor-text hover:border-border hover:bg-surface-muted/40"
                  )}
                >
                  {ticket.description || (
                    <span className="italic text-ink-muted">Add a description…</span>
                  )}
                </div>
              )}
            </div>

            {/* Subtasks */}
            {ticket.type !== "SUBTASK" && ticket.type !== "EPIC" && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Subtasks
                    </h3>
                    {subtaskTotal > 0 && (
                      <span className="font-mono text-[11px] font-medium text-ink-muted">
                        {subtaskDone}/{subtaskTotal} ({subtaskPct}%)
                      </span>
                    )}
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setAddingSubtask((v) => !v)}
                      className="btn-ghost py-1 text-xs"
                    >
                      <Plus size={13} /> Add subtask
                    </button>
                  )}
                </div>

                {subtaskTotal > 0 && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${subtaskPct}%` }}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  {ticket.subtasks.map((sub) => {
                    const isDone = sub.status.category === "DONE";
                    return (
                      <div
                        key={sub.id}
                        className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs transition hover:border-border-strong"
                      >
                        <button
                          type="button"
                          disabled={!canEdit || isBusy(`subtask-${sub.id}`)}
                          onClick={() => run(`subtask-${sub.id}`, () => toggleSubtaskDone(sub))}
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition",
                            isDone
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-border-strong hover:border-brand-500"
                          )}
                        >
                          {isBusy(`subtask-${sub.id}`) ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            isDone && <Check size={11} strokeWidth={3} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openTicket(sub.key)}
                          className="font-mono text-[11px] font-medium text-ink-muted hover:text-brand-600"
                        >
                          {sub.key}
                        </button>
                        <button
                          type="button"
                          onClick={() => openTicket(sub.key)}
                          className={cn(
                            "flex-1 truncate text-left font-medium",
                            isDone ? "line-through text-ink-muted" : "text-ink"
                          )}
                        >
                          {sub.title}
                        </button>
                        {sub.labels.map(({ label }) => (
                          <span
                            key={label.id}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-ink-muted"
                          >
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: label.color }} />
                            {label.name}
                          </span>
                        ))}
                        <StatusPill name={sub.status.name} color={sub.status.color} />
                        <AvatarStack
                          users={
                            sub.assignees && sub.assignees.length > 0
                              ? sub.assignees.map((a) => a.user)
                              : sub.assignee
                              ? [sub.assignee]
                              : []
                          }
                          size="xs"
                          max={3}
                        />
                      </div>
                    );
                  })}
                </div>

                {addingSubtask && (
                  <form onSubmit={submit("subtask", handleAddSubtask)} className="flex flex-wrap items-center gap-2">
                    <input
                      autoFocus
                      className="input-field min-w-[180px] flex-1 py-1.5 text-xs"
                      placeholder="What needs to be done?"
                      value={subtaskTitle}
                      disabled={isBusy("subtask")}
                      onChange={(e) => setSubtaskTitle(e.target.value)}
                    />
                    <div className="w-48">
                      <MultiAssigneeSelect
                        users={users}
                        label=""
                        value={subtaskAssigneeIds}
                        onChange={setSubtaskAssigneeIds}
                        disabled={isBusy("subtask")}
                      />
                    </div>
                    <div className="w-48">
                      <LabelSelect
                        labels={labels}
                        label=""
                        value={subtaskLabelIds}
                        onChange={setSubtaskLabelIds}
                        disabled={isBusy("subtask")}
                        loading={!project}
                      />
                    </div>
                    <LoadingButton type="submit" loading={isBusy("subtask")} className="btn-primary py-1.5 text-xs">
                      Add
                    </LoadingButton>
                    <button
                      type="button"
                      onClick={() => setAddingSubtask(false)}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* Linked Tickets (Blocks, Duplicates, Relates To) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <Link2 size={13} /> Linked Tickets
                </h3>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setAddingLink((v) => !v)}
                    className="btn-ghost py-1 text-xs"
                  >
                    <Plus size={13} /> Link ticket
                  </button>
                )}
              </div>

              {addingLink && (
                <form
                  onSubmit={submit("link", handleAddLink)}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-muted/50 p-2.5"
                >
                  <TextField
                    select
                    size="small"
                    value={linkType}
                    onChange={(e) => setLinkType(e.target.value as "BLOCKS" | "DUPLICATES" | "RELATES_TO")}
                    sx={{ minWidth: 130 }}
                  >
                    <MenuItem value="BLOCKS">blocks</MenuItem>
                    <MenuItem value="DUPLICATES">duplicates</MenuItem>
                    <MenuItem value="RELATES_TO">relates to</MenuItem>
                  </TextField>
                  <input
                    className="input-field flex-1 min-w-[140px] py-1.5 text-xs font-mono uppercase"
                    placeholder="Ticket key (e.g. PYT-8)"
                    value={linkTargetKey}
                    onChange={(e) => setLinkTargetKey(e.target.value)}
                  />
                  <LoadingButton type="submit" loading={isBusy("link")} className="btn-primary py-1.5 text-xs">
                    Link
                  </LoadingButton>
                  <button
                    type="button"
                    onClick={() => setAddingLink(false)}
                    className="btn-secondary py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                </form>
              )}

              <div className="space-y-1.5">
                {ticket.outgoingLinks.map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center gap-2 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs"
                  >
                    <span className={cn("badge uppercase text-[10px]", LINK_TYPE_META[link.type].badge)}>
                      {LINK_TYPE_META[link.type].outward}
                    </span>
                    <button
                      type="button"
                      onClick={() => openTicket(link.targetTicket.key)}
                      className="font-mono font-semibold text-ink-muted hover:text-brand-600"
                    >
                      {link.targetTicket.key}
                    </button>
                    <button
                      type="button"
                      onClick={() => openTicket(link.targetTicket.key)}
                      className="flex-1 truncate text-left font-medium text-ink hover:underline"
                    >
                      {link.targetTicket.title}
                    </button>
                    <StatusPill name={link.targetTicket.status.name} color={link.targetTicket.status.color} />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDeleteLink(link.id)}
                        className="text-ink-muted hover:text-red-600"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}

                {ticket.incomingLinks.map((link) => (
                  <div
                    key={link.id}
                    className="flex items-center gap-2 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs"
                  >
                    <span className={cn("badge uppercase text-[10px]", LINK_TYPE_META[link.type].badge)}>
                      {LINK_TYPE_META[link.type].inward}
                    </span>
                    <button
                      type="button"
                      onClick={() => openTicket(link.sourceTicket.key)}
                      className="font-mono font-semibold text-ink-muted hover:text-brand-600"
                    >
                      {link.sourceTicket.key}
                    </button>
                    <button
                      type="button"
                      onClick={() => openTicket(link.sourceTicket.key)}
                      className="flex-1 truncate text-left font-medium text-ink hover:underline"
                    >
                      {link.sourceTicket.title}
                    </button>
                    <StatusPill name={link.sourceTicket.status.name} color={link.sourceTicket.status.color} />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDeleteLink(link.id)}
                        className="text-ink-muted hover:text-red-600"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}

                {ticket.outgoingLinks.length === 0 && ticket.incomingLinks.length === 0 && (
                  <p className="text-xs text-ink-muted">No linked tickets yet.</p>
                )}
              </div>
            </section>

            {/* Attachments */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <Paperclip size={13} /> Attachments ({ticket.attachments.length})
                </h3>
                {canEdit && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-ghost py-1 text-xs"
                    >
                      {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                      Upload
                    </button>
                  </>
                )}
              </div>

              {ticket.attachments.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ticket.attachments.map((att) => {
                    const isImg = att.mimeType.startsWith("image/");
                    return (
                      <div
                        key={att.id}
                        className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-elevated p-2 text-xs"
                      >
                        {isImg ? (
                          <img
                            src={`/api/attachments/${att.id}?inline=true`}
                            alt={att.filename}
                            className="h-10 w-10 rounded object-cover border border-border shrink-0"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-surface-muted text-ink-muted">
                            <Paperclip size={15} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-ink">{att.filename}</p>
                          <p className="text-[11px] text-ink-muted">
                            {formatFileSize(att.sizeBytes)} · {att.uploader.name.split(" ")[0]}
                          </p>
                        </div>
                        <a
                          href={`/api/attachments/${att.id}`}
                          className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                          title="Download"
                        >
                          <Download size={14} />
                        </a>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAttachment(att.id)}
                            className="rounded p-1 text-ink-muted hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {ticket.attachments.length === 0 && (
                <p className="text-xs text-ink-muted">No files attached. Max 10 MB per file.</p>
              )}
            </section>

            {/* GitHub Commits & PRs */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <GitBranch size={13} /> GitHub Activity ({ticket.githubLinks.length})
                </h3>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setAddingGithub((v) => !v)}
                    className="btn-ghost py-1 text-xs"
                  >
                    <Plus size={13} /> Link PR / Commit
                  </button>
                )}
              </div>

              {addingGithub && (
                <form
                  onSubmit={submit("github", handleAddGithub)}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface-muted/50 p-3 sm:grid-cols-2"
                >
                  <TextField
                    select
                    size="small"
                    value={ghKind}
                    onChange={(e) => setGhKind(e.target.value as "PR" | "COMMIT")}
                  >
                    <MenuItem value="PR">Pull Request</MenuItem>
                    <MenuItem value="COMMIT">Commit</MenuItem>
                  </TextField>
                  <input
                    className="input-field py-1.5 text-xs font-mono"
                    placeholder={ghKind === "PR" ? "#152" : "a1b2c3d"}
                    value={ghId}
                    onChange={(e) => setGhId(e.target.value)}
                    required
                  />
                  <input
                    className="input-field py-1.5 text-xs sm:col-span-2"
                    placeholder="Title / commit message"
                    value={ghTitle}
                    onChange={(e) => setGhTitle(e.target.value)}
                    required
                  />
                  <input
                    className="input-field py-1.5 text-xs"
                    placeholder="https://github.com/..."
                    value={ghUrl}
                    onChange={(e) => setGhUrl(e.target.value)}
                    required
                  />
                  <input
                    className="input-field py-1.5 text-xs font-mono"
                    placeholder="Branch (optional)"
                    value={ghBranch}
                    onChange={(e) => setGhBranch(e.target.value)}
                  />
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button type="button" onClick={() => setAddingGithub(false)} className="btn-secondary py-1.5 text-xs">
                      Cancel
                    </button>
                    <LoadingButton type="submit" loading={isBusy("github")} className="btn-primary py-1.5 text-xs">
                      Attach
                    </LoadingButton>
                  </div>
                </form>
              )}

              <div className="space-y-1.5">
                {ticket.githubLinks.map((gl) => (
                  <a
                    key={gl.id}
                    href={gl.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-xs transition hover:border-border-strong"
                  >
                    {gl.kind === "PR" ? (
                      <GitPullRequest
                        size={14}
                        className={cn(
                          "shrink-0",
                          gl.status === "MERGED"
                            ? "text-violet-600"
                            : gl.status === "CLOSED"
                            ? "text-red-600"
                            : "text-emerald-600"
                        )}
                      />
                    ) : (
                      <GitCommitHorizontal size={14} className="shrink-0 text-ink-muted" />
                    )}
                    <span className="font-mono font-semibold text-ink-muted">{gl.externalId}</span>
                    <span className="flex-1 truncate font-medium text-ink">{gl.title}</span>
                    {gl.branch && (
                      <span className="hidden sm:inline font-mono text-[10px] rounded bg-surface-muted px-1.5 py-0.5 text-ink-muted">
                        {gl.branch}
                      </span>
                    )}
                    <span
                      className={cn(
                        "badge text-[10px] uppercase",
                        gl.status === "MERGED" && "border-violet-200 bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
                        gl.status === "OPEN" && "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
                        gl.status === "CLOSED" && "border-red-200 bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300",
                        gl.status === "COMMITTED" && "border-border bg-surface-muted text-ink-secondary"
                      )}
                    >
                      {gl.status}
                    </span>
                  </a>
                ))}
              </div>
            </section>

            {/* Activity Tabs: Comments & History */}
            <section className="space-y-4 border-t border-border pt-5">
              <div className="flex items-center gap-1 border-b border-border">
                <button
                  type="button"
                  onClick={() => setActiveTab("comments")}
                  className={cn(
                    "inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition",
                    activeTab === "comments"
                      ? "border-brand-600 text-brand-600 dark:text-brand-400"
                      : "border-transparent text-ink-muted hover:text-ink"
                  )}
                >
                  <MessageSquare size={13} />
                  Comments ({ticket.comments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className={cn(
                    "inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition",
                    activeTab === "history"
                      ? "border-brand-600 text-brand-600 dark:text-brand-400"
                      : "border-transparent text-ink-muted hover:text-ink"
                  )}
                >
                  <History size={13} />
                  History ({ticket.activityLogs.length})
                </button>
              </div>

              {activeTab === "comments" ? (
                <div className="space-y-4">
                  {/* Comment list */}
                  <div className="space-y-3">
                    {ticket.comments.map((c) => (
                      <div key={c.id} className="flex gap-2.5">
                        <Avatar name={c.author.name} color={c.author.avatarColor} size="md" />
                        <div className="flex-1 rounded-xl border border-border bg-surface-muted/30 px-3.5 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink">{c.author.name}</span>
                            <span className="text-[11px] text-ink-muted">
                              {formatRelativeTime(c.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-secondary">
                            {c.body.split(/(@[a-zA-Z0-9._-]+)/g).map((part, idx) =>
                              part.startsWith("@") ? (
                                <span
                                  key={idx}
                                  className="rounded bg-brand-50 px-1 py-0.5 font-medium text-brand-700 dark:bg-brand-950/70 dark:text-brand-300"
                                >
                                  {part}
                                </span>
                              ) : (
                                <React.Fragment key={idx}>{part}</React.Fragment>
                              )
                            )}
                          </p>
                          {/* Emoji Reactions Bar */}
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            {(["👍", "✅", "👀", "🚀", "❤️"] as const).map((emoji) => {
                              const matching = reactions.filter((r) => r.commentId === c.id && r.emoji === emoji);
                              const mine = matching.some((r) => r.userId === user?.id);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleToggleReaction(c.id, emoji)}
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] transition",
                                    mine
                                      ? "border-[#1a6fbe] bg-[#eaf3fb] font-semibold text-[#0e5aa0] dark:bg-[#0a3a66] dark:text-[#cfe3f6]"
                                      : matching.length > 0
                                      ? "border-border bg-surface-elevated text-ink-secondary hover:border-[#3d8ad1]"
                                      : "border-transparent text-ink-muted/60 opacity-70 hover:border-border hover:bg-surface-elevated hover:opacity-100"
                                  )}
                                >
                                  <span>{emoji}</span>
                                  {matching.length > 0 && <span className="font-mono text-[10px]">{matching.length}</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                    {ticket.comments.length === 0 && (
                      <p className="py-3 text-center text-xs text-ink-muted">
                        No comments yet. Mention teammates with <code className="kbd">@name</code> to notify them.
                      </p>
                    )}
                  </div>

                  {/* Composer */}
                  {canEdit && (
                    <form onSubmit={submit("comment", handlePostComment)} className="relative space-y-2">
                      <textarea
                        rows={3}
                        className="input-field resize-y text-[13px]"
                        placeholder="Write a comment… type @ to mention, or Ctrl+V to paste a screenshot"
                        value={commentDraft}
                        onChange={(e) => handleCommentChange(e.target.value)}
                        onPaste={handleCommentPaste}
                      />
                      {mentionMatches.length > 0 && (
                        <div className="absolute bottom-full left-0 z-20 mb-1 w-64 overflow-hidden rounded-xl border border-border bg-surface-elevated shadow-popover">
                          {mentionMatches.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => insertMention(u)}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-surface-muted"
                            >
                              <Avatar name={u.name} color={u.avatarColor} size="xs" />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-ink">{u.name}</p>
                                <p className="truncate text-[10px] text-ink-muted">{u.email}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-ink-muted">
                          Tip: <code className="font-mono">@rohith</code> sends an in-app + email notification
                        </span>
                        <button
                          type="submit"
                          disabled={postingComment || !commentDraft.trim()}
                          className="btn-primary py-1.5 text-xs"
                        >
                          {postingComment ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                          Post comment
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {ticket.activityLogs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2.5 text-xs">
                      <Avatar name={log.actor.name} color={log.actor.avatarColor} size="sm" />
                      <div className="flex-1 pt-0.5 leading-relaxed">
                        <span className="font-semibold text-ink">{log.actor.name}</span>{" "}
                        <span className="text-ink-secondary">
                          {log.action === "TICKET_CREATED" && "created this ticket in "}
                          {log.action === "STATUS_CHANGED" && "moved status "}
                          {log.action === "ASSIGNEE_CHANGED" && "changed assignee "}
                          {log.action === "SPRINT_CHANGED" && "changed sprint "}
                          {log.action === "RELEASE_CHANGED" && "changed release "}
                          {log.action === "FIELD_UPDATED" && `updated ${log.field} `}
                          {log.action === "COMMENT_ADDED" && "commented: "}
                          {log.action === "LINK_ADDED" && "added link: "}
                          {log.action === "ATTACHMENT_ADDED" && "uploaded file: "}
                          {log.action === "GITHUB_LINKED" && "linked GitHub item: "}
                          {log.action === "GITHUB_COMMIT" && "pushed commit: "}
                          {log.action === "AUTOMATION_STATUS_CHANGED" && "via automation set status to "}
                          {log.action === "FORM_SUBMITTED" && "submitted via form: "}
                        </span>
                        {log.oldValue && (
                          <>
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 font-medium text-ink-muted line-through">
                              {log.oldValue}
                            </span>{" "}
                            <span className="text-ink-muted">→</span>{" "}
                          </>
                        )}
                        {log.newValue && (
                          <span className="rounded bg-brand-50 px-1.5 py-0.5 font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                            {log.newValue}
                          </span>
                        )}
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {formatRelativeTime(log.createdAt)} · {formatShortDate(log.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                  {ticket.activityLogs.length === 0 && (
                    <p className="py-4 text-center text-xs text-ink-muted">No activity recorded yet.</p>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Right 4 cols: Properties Sidebar */}
          <aside className="lg:col-span-4 space-y-4 bg-surface-muted/25 p-5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Details
            </h3>

            <div className="space-y-3.5 text-xs">
              <FieldRow label="Status">
                <TextField
                  select
                  fullWidth
                  size="small"
                  disabled={!canEdit}
                  value={ticket.statusId}
                  onChange={(e) => patchTicket({ statusId: e.target.value }, "Status updated")}
                >
                  {statuses.map((s) => (
                    <MenuItem key={s.id} value={s.id}>
                      <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: s.color, flexShrink: 0 }} />
                      <span>{s.name}</span>
                    </MenuItem>
                  ))}
                </TextField>
              </FieldRow>

              <FieldRow label="Priority">
                <TextField
                  select
                  fullWidth
                  size="small"
                  disabled={!canEdit}
                  value={ticket.priority}
                  onChange={(e) => patchTicket({ priority: e.target.value }, "Priority updated")}
                >
                  {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as TicketPriority[]).map((p) => (
                    <MenuItem key={p} value={p}>
                      <PriorityIcon priority={p} size={14} />
                      <span>{p.charAt(0) + p.slice(1).toLowerCase()}</span>
                    </MenuItem>
                  ))}
                </TextField>
              </FieldRow>

              <FieldRow label="Issue Type">
                <TextField
                  select
                  fullWidth
                  size="small"
                  disabled={!canEdit}
                  value={ticket.type}
                  onChange={(e) => patchTicket({ type: e.target.value }, "Type updated")}
                >
                  {/* A subtask needs a parent, so new ones are added from inside their parent */}
                  {(["EPIC", "STORY", "TASK", "BUG", "SUBTASK"] as TicketType[])
                    .filter((t) => t !== "SUBTASK" || ticket.type === "SUBTASK")
                    .map((t) => (
                    <MenuItem key={t} value={t}>
                      <TypeIcon type={t} size={14} />
                      <span>{t.charAt(0) + t.slice(1).toLowerCase()}</span>
                    </MenuItem>
                  ))}
                </TextField>
              </FieldRow>

              <FieldRow label="Assignees">
                <MultiAssigneeSelect
                  users={users}
                  label=""
                  commitOnClose
                  disabled={!canEdit}
                  value={
                    ticket.assignees && ticket.assignees.length > 0
                      ? ticket.assignees.map((a) => a.user.id)
                      : ticket.assigneeId
                      ? [ticket.assigneeId]
                      : []
                  }
                  onChange={(ids) => patchTicket({ assigneeIds: ids }, "Assignees updated")}
                />
              </FieldRow>

              {ticket.type !== "EPIC" && (
                <FieldRow label="Sprint">
                  <TextField
                    select
                    fullWidth
                    size="small"
                    disabled={!canEdit || ticket.type === "SUBTASK"}
                    helperText={ticket.type === "SUBTASK" ? "Follows its parent ticket" : undefined}
                    value={ticket.sprintId || ""}
                    onChange={(e) => patchTicket({ sprintId: e.target.value || null }, "Sprint updated")}
                    slotProps={{ select: { displayEmpty: true } }}
                  >
                    <MenuItem value="">Backlog</MenuItem>
                    {sprints.map((s) => (
                      <MenuItem key={s.id} value={s.id}>
                        <span>{s.name}</span>
                        <Typography component="span" sx={{ ml: "auto", fontSize: "0.65rem", color: "text.secondary" }}>
                          {s.status}
                        </Typography>
                      </MenuItem>
                    ))}
                  </TextField>
                </FieldRow>
              )}

              {ticket.type !== "EPIC" && ticket.type !== "SUBTASK" && (
                <FieldRow label="Epic">
                  <TextField
                    select
                    fullWidth
                    size="small"
                    disabled={!canEdit}
                    value={ticket.epicId || ""}
                    onChange={(e) => patchTicket({ epicId: e.target.value || null }, "Epic updated")}
                    slotProps={{ select: { displayEmpty: true } }}
                  >
                    <MenuItem value="">
                      <span className="text-ink-muted">No Epic</span>
                    </MenuItem>
                    {epics.map((ep) => (
                      <MenuItem key={ep.id} value={ep.id}>
                        <Typography component="span" sx={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "text.secondary" }}>
                          {ep.key}
                        </Typography>
                        <span className="truncate">{ep.title}</span>
                      </MenuItem>
                    ))}
                  </TextField>
                </FieldRow>
              )}

              <FieldRow label="Release">
                <TextField
                  select
                  fullWidth
                  size="small"
                  disabled={!canEdit}
                  value={ticket.releaseId || ""}
                  onChange={(e) => patchTicket({ releaseId: e.target.value || null }, "Release updated")}
                  slotProps={{ select: { displayEmpty: true } }}
                >
                  <MenuItem value="">
                    <span className="text-ink-muted">None</span>
                  </MenuItem>
                  {releases.map((r) => (
                    <MenuItem key={r.id} value={r.id}>
                      <span className="font-mono">{r.name}</span>
                      <Typography component="span" sx={{ ml: "auto", fontSize: "0.65rem", color: "text.secondary" }}>
                        {r.status}
                      </Typography>
                    </MenuItem>
                  ))}
                </TextField>
              </FieldRow>

              <FieldRow label="Story Points">
                <TextField
                  select
                  fullWidth
                  size="small"
                  disabled={!canEdit}
                  value={ticket.storyPoints ?? ""}
                  onChange={(e) =>
                    patchTicket(
                      { storyPoints: e.target.value ? Number(e.target.value) : null },
                      "Story points updated"
                    )
                  }
                  slotProps={{ select: { displayEmpty: true } }}
                >
                  <MenuItem value="">
                    <span className="text-ink-muted">Unestimated</span>
                  </MenuItem>
                  {STORY_POINT_OPTIONS.map((p) => (
                    <MenuItem key={p} value={String(p)}>
                      <span className="font-mono">{p}</span>
                      <span>pt{p === 1 ? "" : "s"}</span>
                    </MenuItem>
                  ))}
                </TextField>
              </FieldRow>

              <FieldRow label="Due Date">
                <PyDatePicker
                  disabled={!canEdit}
                  value={ticket.dueDate ? ticket.dueDate.slice(0, 10) : ""}
                  onChange={(val) => patchTicket({ dueDate: val || null }, "Due date updated")}
                />
              </FieldRow>

              <FieldRow label="Labels">
                <LabelSelect
                  labels={labels}
                  label=""
                  commitOnClose
                  disabled={!canEdit}
                  loading={!project}
                  value={ticket.labels.map(({ label }) => label.id)}
                  onChange={(ids) => patchTicket({ labelIds: ids }, "Labels updated")}
                />
              </FieldRow>

              <div className="border-t border-border pt-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <Clock size={12} /> Time Logged
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#1a6fbe] dark:text-[#6face0]">
                    {formatDuration(totalMinutes)}
                  </span>
                </div>
                {canEdit && (
                  <form onSubmit={submit("worklog", handleLogWork)} className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      placeholder="Hrs"
                      className="input-field w-16 text-xs font-mono"
                      value={logHours}
                      onChange={(e) => setLogHours(e.target.value)}
                    />
                    <input
                      placeholder="What did you work on?"
                      className="input-field flex-1 text-xs"
                      value={logNote}
                      onChange={(e) => setLogNote(e.target.value)}
                    />
                    <LoadingButton type="submit" loading={isBusy("worklog")} className="btn-secondary px-2.5 text-xs">
                      Log
                    </LoadingButton>
                  </form>
                )}
                {workLogs.length > 0 && (
                  <div className="max-h-28 space-y-1.5 overflow-y-auto pr-1">
                    {workLogs.map((wl) => (
                      <div key={wl.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-ink-secondary">
                          <strong className="text-ink">{wl.userName.split(" ")[0]}</strong>
                          {wl.description ? `: ${wl.description}` : ""}
                        </span>
                        <span className="font-mono font-semibold text-ink-muted shrink-0">
                          {formatDuration(wl.minutes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-border pt-3 space-y-2 text-[11px] text-ink-muted">
                {ticket.reporter && (
                  <div className="flex items-center justify-between">
                    <span>Reporter</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                      <Avatar name={ticket.reporter.name} color={ticket.reporter.avatarColor} size="xs" />
                      {ticket.reporter.name}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span>Created</span>
                  <span>{formatShortDate(ticket.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Updated</span>
                  <span>{formatRelativeTime(ticket.updatedAt)}</span>
                </div>
                {ticket.resolvedAt && (
                  <div className="flex items-center justify-between">
                    <span>Resolved</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {formatShortDate(ticket.resolvedAt)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-medium text-ink-muted">{label}</label>
      {children}
    </div>
  );
}
