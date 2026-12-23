"use client";

import React, { useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { Menu, MenuItem } from "@mui/material";
import {
  Bold,
  ChevronDown,
  Code,
  Italic,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  SquareCode,
  Strikethrough,
  Table,
  Underline,
  Undo2,
} from "lucide-react";
import { FontControls, InsertControls, ParagraphControls, TextEffectControls } from "@/frontend/components/pages/FormatControls";
import { ToolbarButton } from "@/frontend/components/pages/ToolbarButton";
import { Modal } from "@/frontend/components/ui/Modal";
import { isSafeLink } from "@/shared/links";

const HEADING_LEVELS = [1, 2, 3, 4] as const;

const TABLE_ACTIONS = [
  { label: "Add row above", command: "addRowBefore" },
  { label: "Add row below", command: "addRowAfter" },
  { label: "Add column to the left", command: "addColumnBefore" },
  { label: "Add column to the right", command: "addColumnAfter" },
  { label: "Merge cells", command: "mergeCells" },
  { label: "Split cell", command: "splitCell" },
  { label: "Header row on or off", command: "toggleHeaderRow" },
  { label: "Header column on or off", command: "toggleHeaderColumn" },
  { label: "Delete row", command: "deleteRow" },
  { label: "Delete column", command: "deleteColumn" },
  { label: "Delete table", command: "deleteTable" },
] as const;

/** "example.com" means a website, and "a@b.com" an email address. */
function toHref(input: string): string {
  const text = input.trim();
  if (!text || isSafeLink(text) || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) return text;
  return /^[^\s/@]+@[^\s/@]+$/.test(text) ? `mailto:${text}` : `https://${text}`;
}

const Divider = () => <span className="mx-1 h-5 w-px bg-border" aria-hidden />;

export function EditorToolbar({ editor }: { editor: Editor }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [tableMenu, setTableMenu] = useState<HTMLElement | null>(null);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      heading: HEADING_LEVELS.find((level) => e.isActive("heading", { level })) ?? 0,
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      taskList: e.isActive("taskList"),
      blockquote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      table: e.isActive("table"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  // Focuses at once; the command alone waits a frame, and could miss the next letter typed
  const chain = () => {
    editor.view.focus();
    return editor.chain().focus();
  };

  const href = toHref(linkText);
  const linkInvalid = Boolean(href) && !isSafeLink(href);

  function saveLink(e: React.FormEvent) {
    e.preventDefault();
    if (linkInvalid) return;
    setLinkOpen(false);
    if (!href) chain().extendMarkRange("link").unsetLink().run();
    else if (editor.state.selection.empty && !state.link) {
      chain().insertContent({ type: "text", text: linkText.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain().extendMarkRange("link").setLink({ href }).run();
  }

  return (
    <div className="sticky top-0 z-10 border-b border-border bg-surface-elevated px-3 py-1.5">
      <div role="toolbar" aria-label="Text formatting" className="flex flex-wrap items-center gap-0.5">
        <ToolbarButton label="Undo" disabled={!state.canUndo} onClick={() => chain().undo().run()}>
          <Undo2 size={15} />
        </ToolbarButton>
        <ToolbarButton label="Redo" disabled={!state.canRedo} onClick={() => chain().redo().run()}>
          <Redo2 size={15} />
        </ToolbarButton>
        <Divider />
        <select
          aria-label="Text style"
          value={state.heading}
          onChange={(e) => {
            const level = HEADING_LEVELS.find((l) => l === Number(e.target.value));
            if (level) chain().setHeading({ level }).run();
            else chain().setParagraph().run();
          }}
          className="rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-ink hover:bg-surface-muted"
        >
          <option value={0}>Normal text</option>
          {HEADING_LEVELS.map((level) => (
            <option key={level} value={level}>Heading {level}</option>
          ))}
        </select>
        <FontControls editor={editor} chain={chain} />
        <Divider />
        <ToolbarButton label="Bold" active={state.bold} onClick={() => chain().toggleBold().run()}>
          <Bold size={15} />
        </ToolbarButton>
        <ToolbarButton label="Italic" active={state.italic} onClick={() => chain().toggleItalic().run()}>
          <Italic size={15} />
        </ToolbarButton>
        <ToolbarButton label="Underline" active={state.underline} onClick={() => chain().toggleUnderline().run()}>
          <Underline size={15} />
        </ToolbarButton>
        <ToolbarButton label="Strikethrough" active={state.strike} onClick={() => chain().toggleStrike().run()}>
          <Strikethrough size={15} />
        </ToolbarButton>
        <TextEffectControls editor={editor} chain={chain} />
        <Divider />
        <ParagraphControls editor={editor} chain={chain} />
        <Divider />
        <ToolbarButton label="Inline code" active={state.code} onClick={() => chain().toggleCode().run()}>
          <Code size={15} />
        </ToolbarButton>
        <ToolbarButton
          label="Link"
          active={state.link}
          onClick={() => {
            setLinkText(String(editor.getAttributes("link").href ?? ""));
            setLinkOpen(true);
          }}
        >
          <LinkIcon size={15} />
        </ToolbarButton>
        <Divider />
        <ToolbarButton label="Bullet list" active={state.bulletList} onClick={() => chain().toggleBulletList().run()}>
          <List size={15} />
        </ToolbarButton>
        <ToolbarButton label="Numbered list" active={state.orderedList} onClick={() => chain().toggleOrderedList().run()}>
          <ListOrdered size={15} />
        </ToolbarButton>
        <ToolbarButton label="Checklist" active={state.taskList} onClick={() => chain().toggleTaskList().run()}>
          <ListChecks size={15} />
        </ToolbarButton>
        <Divider />
        <ToolbarButton label="Quote" active={state.blockquote} onClick={() => chain().toggleBlockquote().run()}>
          <Quote size={15} />
        </ToolbarButton>
        <ToolbarButton label="Code block" active={state.codeBlock} onClick={() => chain().toggleCodeBlock().run()}>
          <SquareCode size={15} />
        </ToolbarButton>
        <ToolbarButton label="Divider" onClick={() => chain().setHorizontalRule().run()}>
          <Minus size={15} />
        </ToolbarButton>
        <InsertControls editor={editor} chain={chain} />
        {state.table ? (
          <ToolbarButton
            label="Change table"
            aria-haspopup="menu"
            aria-expanded={Boolean(tableMenu)}
            onClick={(e) => setTableMenu(e.currentTarget)}
          >
            <Table size={15} />
            <ChevronDown size={11} />
          </ToolbarButton>
        ) : (
          <ToolbarButton
            label="Insert table"
            onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          >
            <Table size={15} />
          </ToolbarButton>
        )}
      </div>

      <Menu open={Boolean(tableMenu)} anchorEl={tableMenu} onClose={() => setTableMenu(null)} disableRestoreFocus>
        {TABLE_ACTIONS.map(({ label, command }) => (
          <MenuItem
            key={command}
            dense
            onClick={() => {
              setTableMenu(null);
              chain()[command]().run();
            }}
          >
            {label}
          </MenuItem>
        ))}
      </Menu>

      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title="Link" description="Leave this empty to remove the link.">
        <form onSubmit={saveLink} className="space-y-4">
          <div>
            <label htmlFor="page-link" className="mb-1 block text-xs font-medium text-ink-secondary">Address</label>
            <input
              id="page-link"
              autoFocus
              className="input-field"
              placeholder="https://example.com"
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
            />
            {linkInvalid && <p className="mt-1 text-xs text-red-600 dark:text-red-400">Use a web, email or phone link.</p>}
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="btn-secondary" onClick={() => setLinkOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Save Link</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
