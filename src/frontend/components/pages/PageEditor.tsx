"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import { FileDown, FolderInput, Printer, Trash2 } from "lucide-react";
import { useDeletePageMutation, useGetPagesQuery, useMovePageMutation } from "@/frontend/api/services/pages-api";
import { EditorToolbar } from "@/frontend/components/pages/EditorToolbar";
import { WordCount } from "@/frontend/components/pages/FormatControls";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { Modal } from "@/frontend/components/ui/Modal";
import { useBusy } from "@/frontend/hooks/useBusy";
import { usePageAutosave, type SaveStatus } from "@/frontend/hooks/usePageAutosave";
import { isOnlyFiles, openLink, PAGE_EXTENSIONS, showContent } from "@/frontend/lib/page-document";
import { downloadForWord, printPage } from "@/frontend/lib/page-export";
import { getAncestors, getMoveTargets, UNTITLED } from "@/frontend/lib/page-tree";
import { useAppActions } from "@/frontend/store/hooks";
import { roleAtLeast } from "@/shared/roles";
import type { PageContent, PageDTO } from "@/shared/types/api";
import { formatRelativeTime } from "@/shared/utils";

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "Saved",
  saving: "Saving…",
  failed: "Not saved",
  conflict: "Not saved",
};

const shownTitle = (title: string) => (title === UNTITLED ? "" : title);

/** One page. Mount it with the page's id as `key`, so each page gets its own editor. */
export function PageEditor({ page, projectKey, role }: { page: PageDTO; projectKey: string; role: UserRole }) {
  const router = useRouter();
  const { toast } = useAppActions();
  const confirm = useConfirm();
  const { data: pages = [] } = useGetPagesQuery(projectKey);
  const [movePage] = useMovePageMutation();
  const [deletePage] = useDeletePageMutation();
  const { run, submit, isBusy } = useBusy();

  const canEdit = roleAtLeast(role, "MEMBER");
  const canDelete = roleAtLeast(role, "MANAGER");

  const [title, setTitle] = useState(shownTitle(page.title));
  const [unreadable, setUnreadable] = useState(false);
  const [moving, setMoving] = useState(false);
  const [moveTo, setMoveTo] = useState("");

  const editorRef = useRef<Editor | null>(null);
  const showPage = useCallback((next: PageDTO) => {
    setTitle(shownTitle(next.title));
    if (!editorRef.current) return; // It will start with this version
    try {
      showContent(editorRef.current, next.content);
      setUnreadable(false);
    } catch {
      setUnreadable(true);
    }
  }, []);
  const { status, error, edit, discard, resolveConflict } = usePageAutosave({ page, projectKey, onReplace: showPage });

  /** Pages hold no files yet. Left alone, the browser would leave the app to open a dropped one. */
  const refuseFiles = (data: DataTransfer | null) => {
    if (!isOnlyFiles(data)) return false;
    toast("Files can't be added to a page yet. For a picture on the web, use Insert picture.", "error");
    return true;
  };

  const editable = canEdit && !unreadable;
  const editor = useEditor({
    extensions: PAGE_EXTENSIONS,
    content: page.content as JSONContent,
    editable,
    immediatelyRender: false,
    // Without this, content the editor doesn't know would load as empty and then be saved that way
    enableContentCheck: true,
    onContentError: () => setUnreadable(true),
    onUpdate: ({ editor: current }) => edit({ content: current.getJSON() as PageContent }),
    editorProps: {
      attributes: { class: "page-content", "aria-label": "Page content" },
      handleClick: openLink,
      handlePaste: (_view, event) => refuseFiles(event.clipboardData),
      handleDrop: (_view, event) => refuseFiles(event.dataTransfer),
    },
  });
  useEffect(() => {
    editorRef.current = editor;
    editor?.setEditable(editable, false);
  }, [editor, editable]);

  const handleMove = async () => {
    const { error: failed } = await movePage({ id: page.id, parentId: moveTo || null });
    if (failed) return;
    setMoving(false);
    toast("Page moved");
  };

  const handleDelete = async () => {
    const childCount = pages.filter((p) => p.parentId === page.id).length;
    const note = childCount > 0 ? " The pages under it move up a level." : "";
    if (!(await confirm({ title: `Delete "${title || UNTITLED}"?`, description: `This can't be undone.${note}`, confirmLabel: "Delete page", tone: "danger" }))) return;
    const { error: failed } = await deletePage(page.id);
    if (failed) return;
    discard();
    toast("Page deleted");
    const parentId = pages.find((p) => p.id === page.id)?.parentId;
    router.push(`/projects/${projectKey}/pages${parentId ? `/${parentId}` : ""}`);
  };

  return (
    <article>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-2 text-xs text-ink-muted">
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Link href={`/projects/${projectKey}/pages`} className="hover:text-ink">Pages</Link>
          {getAncestors(pages, page.id).map((p) => (
            <React.Fragment key={p.id}>
              <span>/</span>
              <Link href={`/projects/${projectKey}/pages/${p.id}`} className="max-w-[180px] truncate hover:text-ink">
                {p.title}
              </Link>
            </React.Fragment>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          {canEdit && (
            <span role="status" className={status === "failed" || status === "conflict" ? "mr-1 font-semibold text-red-600 dark:text-red-400" : "mr-1"}>
              {STATUS_TEXT[status]}
            </span>
          )}
          {editor && !unreadable && (
            <>
              <button type="button" className="btn-ghost text-xs" title="Print, or save as a PDF" onClick={() => printPage(title || UNTITLED, editor.getHTML())}>
                <Printer size={13} /> Print / PDF
              </button>
              <button type="button" className="btn-ghost text-xs" title="Download for Microsoft Word" onClick={() => downloadForWord(title || UNTITLED, editor.getHTML())}>
                <FileDown size={13} /> Word
              </button>
            </>
          )}
          {canEdit && (
            <button
              type="button"
              className="btn-ghost text-xs"
              onClick={() => {
                setMoveTo(pages.find((p) => p.id === page.id)?.parentId ?? "");
                setMoving(true);
              }}
            >
              <FolderInput size={13} /> Move
            </button>
          )}
          {canDelete && (
            <button type="button" className="btn-ghost text-xs" disabled={isBusy("delete")} onClick={() => run("delete", handleDelete)}>
              <Trash2 size={13} /> Delete
            </button>
          )}
        </div>
      </div>

      {editable && editor && <EditorToolbar editor={editor} />}

      <div className="mx-auto max-w-3xl px-5 py-8">
        {status === "conflict" && (
          <div role="alert" className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <p className="font-semibold">Someone else changed this page while you were editing.</p>
            <p className="mt-1 text-xs">Your latest changes aren&apos;t saved. Copy anything you need before you choose.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-secondary text-xs" disabled={isBusy("resolve")} onClick={() => run("resolve", () => resolveConflict("theirs"))}>
                Show their version
              </button>
              <button type="button" className="btn-secondary text-xs" disabled={isBusy("resolve")} onClick={() => run("resolve", () => resolveConflict("mine"))}>
                Replace theirs with mine
              </button>
            </div>
          </div>
        )}
        {status === "failed" && (
          <p role="alert" className="mb-5 text-sm text-red-600 dark:text-red-400">Your changes aren&apos;t saved. {error}</p>
        )}
        {unreadable && (
          <p role="alert" className="mb-5 text-sm text-red-600 dark:text-red-400">
            The latest version of this page can&apos;t be shown here, so editing is off to protect it. Reload to try again.
          </p>
        )}

        <div className="grid grid-cols-1 text-3xl font-bold text-ink">
          {/* Same text in the same place, so the box is as tall as a title of several lines */}
          <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre-wrap break-words">
            {title || UNTITLED}{" "}
          </span>
          <textarea
            rows={1}
            className="col-start-1 row-start-1 resize-none overflow-hidden bg-transparent placeholder:text-ink-muted focus:outline-none"
            aria-label="Page title"
            placeholder={UNTITLED}
            maxLength={200}
            readOnly={!editable}
            autoFocus={canEdit && page.title === UNTITLED}
            value={title}
            onChange={(e) => {
              const next = e.target.value.replace(/\s*\n\s*/g, " "); // Pasted lines
              setTitle(next);
              edit({ title: next.trim() || UNTITLED });
            }}
            onKeyDown={(e) => {
              // While composing (Hindi, Japanese…), Enter picks a word
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              // The command alone focuses a frame later, and the next letter would land in the title
              editor?.view.focus();
              editor?.commands.focus("start");
            }}
          />
        </div>
        <p className="mb-6 mt-2 text-xs text-ink-muted">
          Created by {page.createdBy?.name ?? "a former user"} · Edited {formatRelativeTime(page.editedAt)}
          {page.updatedBy && ` by ${page.updatedBy.name}`}
        </p>
        <EditorContent editor={editor} />
        {editor && <WordCount editor={editor} />}
      </div>

      <Modal open={moving} onClose={() => setMoving(false)} title="Move page" description="The pages under it move along.">
        <form onSubmit={submit("move", handleMove)} className="space-y-4">
          <div>
            <label htmlFor="move-page-to" className="mb-1 block text-xs font-medium text-ink-secondary">Move under</label>
            <select id="move-page-to" className="input-field" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              <option value="">Top level</option>
              {getMoveTargets(pages, page.id).map((t) => (
                <option key={t.id} value={t.id}>
                  {"\u00a0\u00a0\u00a0".repeat(t.depth)}
                  {t.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="btn-secondary" onClick={() => setMoving(false)}>Cancel</button>
            <LoadingButton type="submit" loading={isBusy("move")} className="btn-primary">Move Page</LoadingButton>
          </div>
        </form>
      </Modal>
    </article>
  );
}
