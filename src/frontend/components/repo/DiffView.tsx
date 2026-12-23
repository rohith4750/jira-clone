"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, MessageSquarePlus } from "lucide-react";
import { GithubHtml } from "@/frontend/components/repo/RepoText";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { parsePatch, type DiffLine } from "@/frontend/lib/diff";
import type { DiffFile, LineComment } from "@/shared/types/repo";
import { cn, formatRelativeTime } from "@/shared/utils";

type Side = "LEFT" | "RIGHT";
/** Resolves to false when the comment wasn't saved */
export type AddLineComment = (comment: { path: string; line: number; side: Side; body: string }) => Promise<boolean>;

const LINE_STYLE: Record<DiffLine["kind"], string> = {
  add: "bg-[#e3f7ec] dark:bg-[#123f35]",
  remove: "bg-[#fdecec] dark:bg-[#4a2230]",
  same: "",
  hunk: "bg-surface-muted text-ink-muted",
};
const SIGN: Record<DiffLine["kind"], string> = { add: "+", remove: "-", same: " ", hunk: " " };

export function DiffView({ files, comments = [], onComment }: { files: DiffFile[]; comments?: LineComment[]; onComment?: AddLineComment }) {
  return (
    <div className="space-y-4">
      {files.map((file) => (
        <FileDiff
          key={file.path}
          file={file}
          // Hundreds of open files would freeze the page
          startsOpen={files.length <= 40}
          comments={comments.filter((c) => c.path === file.path)}
          onComment={onComment}
        />
      ))}
    </div>
  );
}

function FileDiff({ file, startsOpen, comments, onComment }: { file: DiffFile; startsOpen: boolean; comments: LineComment[]; onComment?: AddLineComment }) {
  const [open, setOpen] = useState(startsOpen);
  const [writing, setWriting] = useState<{ line: number; side: Side } | null>(null);
  const lines = useMemo(() => (open && file.patch ? parsePatch(file.patch) : []), [open, file.patch]);
  const outdated = comments.filter((c) => c.line === null);

  return (
    <section aria-label={file.path} className="card overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn("flex w-full items-center gap-2.5 bg-surface-muted/50 px-4 py-3 text-left text-[13px] transition hover:bg-surface-muted", open && "border-b border-border")}
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="min-w-0 flex-1 truncate font-mono font-semibold text-ink">
          {file.previousPath && `${file.previousPath} → `}
          {file.path}
        </span>
        <span className="shrink-0 text-xs capitalize text-ink-muted">{file.status}</span>
        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">+{file.additions}</span>
        <span className="font-mono font-semibold text-red-700 dark:text-red-300">-{file.deletions}</span>
      </button>
      {open && !file.patch && (
        <p className="px-4 py-3 text-xs text-ink-muted">
          {file.status === "renamed" ? "Renamed without changes." : "This file is binary or too large to compare here."}
        </p>
      )}
      {open && file.patch && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse font-mono text-[12.5px] leading-[22px]">
            <tbody>
              {lines.map((line, i) => {
                const side: Side = line.kind === "remove" ? "LEFT" : "RIGHT";
                const number = side === "LEFT" ? line.oldLine : line.newLine;
                const here = comments.filter((c) => c.line !== null && c.line === number && c.side === side);
                const isWriting = writing !== null && writing.line === number && writing.side === side;
                return (
                  <React.Fragment key={i}>
                    <tr className={cn("group", LINE_STYLE[line.kind])}>
                      <td className="w-10 select-none px-2 text-right align-top text-ink-muted">{line.oldLine}</td>
                      <td className="w-10 select-none px-2 text-right align-top text-ink-muted">{line.newLine}</td>
                      <td className="w-6 align-top">
                        {onComment && number !== null && (
                          <button
                            type="button"
                            aria-label={`Comment on line ${number}`}
                            onClick={() => setWriting({ line: number, side })}
                            className="flex h-[22px] items-center text-brand-600 opacity-0 focus:opacity-100 group-hover:opacity-100"
                          >
                            <MessageSquarePlus size={13} />
                          </button>
                        )}
                      </td>
                      <td className="whitespace-pre pr-4 text-ink">
                        <span className="select-none text-ink-muted">{SIGN[line.kind]} </span>
                        {line.text}
                      </td>
                    </tr>
                    {(here.length > 0 || isWriting) && (
                      <tr>
                        <td colSpan={4} className="border-y border-border bg-surface-elevated px-4 py-3 font-sans">
                          <div className="max-w-3xl space-y-3">
                            {here.map((c) => (
                              <LineCommentCard key={c.id} comment={c} />
                            ))}
                            {isWriting && onComment && (
                              <CommentForm
                                label={`Comment on line ${number}`}
                                onCancel={() => setWriting(null)}
                                onSave={async (body) => {
                                  const saved = await onComment({ path: file.path, ...writing, body });
                                  if (saved) setWriting(null);
                                  return saved;
                                }}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {open && outdated.length > 0 && (
        <div className="space-y-3 border-t border-border px-4 py-3">
          <p className="text-xs font-semibold text-ink-muted">Comments on lines that have changed since</p>
          {outdated.map((c) => (
            <LineCommentCard key={c.id} comment={c} />
          ))}
        </div>
      )}
    </section>
  );
}

function LineCommentCard({ comment }: { comment: LineComment }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2 text-xs">
      <p className="mb-1 text-ink-muted">
        <strong className="text-ink">{comment.author}</strong> · {formatRelativeTime(comment.date)}
      </p>
      <GithubHtml html={comment.html} />
    </div>
  );
}

export function CommentForm({ label, onSave, onCancel }: { label: string; onSave: (body: string) => Promise<boolean>; onCancel?: () => void }) {
  const [body, setBody] = useState("");
  const { submit, isBusy } = useBusy();
  return (
    <form
      className="space-y-2"
      onSubmit={submit("comment", async () => {
        if (body.trim() && (await onSave(body.trim()))) setBody("");
      })}
    >
      <textarea
        aria-label={label}
        placeholder={`${label}. Markdown works here.`}
        rows={4}
        maxLength={20000}
        autoFocus={Boolean(onCancel)}
        className="input-field"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>}
        <LoadingButton type="submit" loading={isBusy("comment")} disabled={!body.trim()} className="btn-primary">Comment</LoadingButton>
      </div>
    </form>
  );
}
