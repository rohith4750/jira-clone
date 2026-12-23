import { Link } from "@tiptap/extension-link";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { ReplaceStep } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";
import type { Editor, JSONContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { FORMATTING_EXTENSIONS } from "@/frontend/lib/page-formatting";
import { isSafeLink } from "@/shared/links";
import type { PageContent } from "@/shared/types/api";

/** What a page can contain. The server checks for the same set, in page-content.ts. */
export const PAGE_EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, link: false }),
  Link.extend({
    // The address only. A pasted link also brings the styling of the site it came from.
    addAttributes: () => ({ href: { default: null } }),
  }).configure({ openOnClick: false, defaultProtocol: "https", isAllowedUri: (url) => isSafeLink(url) }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true } }),
  ...FORMATTING_EXTENSIONS,
  Placeholder.configure({ placeholder: "Write something…" }),
];

/**
 * Shows a newer version of the page. Only what differs is replaced, so the cursor
 * stays in place, and Undo covers the user's own edits but never a teammate's.
 * Throws when the content has something this editor doesn't know.
 */
export function showContent(editor: Editor, content: PageContent) {
  const next = editor.schema.nodeFromJSON(content as JSONContent);
  next.check();

  const { doc, tr } = editor.state;
  const start = doc.content.findDiffStart(next.content);
  const end = doc.content.findDiffEnd(next.content);
  if (start === null || !end) return;

  // Where text repeats, the end can be found before the start
  const shift = Math.max(0, start - Math.min(end.a, end.b));
  editor.view.dispatch(
    tr
      // Not tr.replace(), which may adjust the content, and the result must match the server's
      .step(new ReplaceStep(start, end.a + shift, next.slice(start, end.b + shift)))
      .setMeta("addToHistory", false)
      .setMeta("preventUpdate", true)
  );
}

/** Browsers don't follow links in text that can be edited, so a click does it here. */
export function openLink(view: EditorView, _pos: number, event: MouseEvent): boolean {
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (!link || !view.editable || event.button !== 0 || event.shiftKey) return false;
  // A copy outside the editor opens the way any link does
  (link.cloneNode() as HTMLAnchorElement).click();
  return true;
}

/** Something copied from Excel or Word brings a picture along, but has text to paste too. */
export function isOnlyFiles(data: DataTransfer | null): boolean {
  return Boolean(data?.files.length) && !data?.types.some((type) => type.startsWith("text/"));
}
