"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, MessageSquarePlus } from "lucide-react";
import { DiffStat } from "@/frontend/components/repo/RepoParts";
import { GithubHtml } from "@/frontend/components/repo/RepoText";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { TONE_CLASS, type Tone } from "@/frontend/components/ui/PageParts";
import { useBusy } from "@/frontend/hooks/useBusy";
import { parsePatch, type DiffLine } from "@/frontend/lib/diff";
import type { DiffFile, LineComment } from "@/shared/types/repo";
import { cn, formatRelativeTime, plural } from "@/shared/utils";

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

const STATUS_TONE: Record<string, Tone> = { added: "green", removed: "red", renamed: "violet" };

/** How much changed, above the files */
export function FilesHeading({ files }: { files: DiffFile[] }) {
  return (
    <h3 className="flex flex-wrap items-center gap-3 pt-1 text-[15px] font-bold text-ink">
      {/* GitHub lists at most 300 files */}
      {files.length >= 300 ? "First 300 changed files" : plural(files.length, "changed file")}
      <DiffStat additions={files.reduce((sum, f) => sum + f.additions, 0)} deletions={files.reduce((sum, f) => sum + f.deletions, 0)} />
    </h3>
  );
}

/** A new object each time, so the same file can be chosen again */
export interface DiffTarget {
  path: string;
}

export function DiffView({
  files,
  comments = [],
  onComment,
  target,
}: {
  files: DiffFile[];
  comments?: LineComment[];
  onComment?: AddLineComment;
  /** The file to open and scroll to */
  target?: DiffTarget | null;
}) {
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
          target={target?.path === file.path ? target : null}
        />
      ))}
    </div>
  );
}

function FileDiff({ file, startsOpen, comments, onComment, target }: { file: DiffFile; startsOpen: boolean; comments: LineComment[]; onComment?: AddLineComment; target: DiffTarget | null }) {
  const [open, setOpen] = useState(startsOpen);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!target) return;
    setOpen(true);
    card.current?.scrollIntoView({ block: "start" });
  }, [target]);
  const [writing, setWriting] = useState<{ line: number; side: Side } | null>(null);
  const lines = useMemo(() => (open && file.patch ? parsePatch(file.patch) : []), [open, file.patch]);
  const nameStart = file.path.lastIndexOf("/") + 1;
  const outdated = comments.filter((c) => c.line === null);

  return (
    <section ref={card} aria-label={file.path} className="card scroll-mt-5 overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn("flex w-full items-center gap-2.5 bg-surface-muted/50 px-4 py-3 text-left text-[13px] transition hover:bg-surface-muted", open && "border-b border-border")}
      >
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="min-w-0 flex-1 truncate font-mono text-ink-muted" title={file.path}>
          {file.previousPath && `${file.previousPath} → `}
          {file.path.slice(0, nameStart)}
          <span className="font-semibold text-ink">{file.path.slice(nameStart)}</span>
        </span>
        <span className={cn("tag capitalize", TONE_CLASS[STATUS_TONE[file.status] ?? "gray"])}>{file.status}</span>
        <DiffStat additions={file.additions} deletions={file.deletions} />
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
