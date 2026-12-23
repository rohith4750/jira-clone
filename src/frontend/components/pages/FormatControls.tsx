"use client";

import React, { useState } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { Menu, MenuItem, Popover } from "@mui/material";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Check,
  ChevronDown,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  RemoveFormatting,
  SeparatorHorizontal,
  Subscript,
  Superscript,
  UnfoldVertical,
} from "lucide-react";
import { ToolbarButton } from "@/frontend/components/pages/ToolbarButton";
import { Modal } from "@/frontend/components/ui/Modal";
import { isImageAddress, LINE_HEIGHTS } from "@/shared/page-formats";

const FONTS = [
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Calibri", value: "Calibri, sans-serif" },
  { label: "Cambria", value: "Cambria, serif" },
  { label: "Courier New", value: "Courier New, monospace" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Times New Roman", value: "Times New Roman, serif" },
  { label: "Verdana", value: "Verdana, sans-serif" },
];
const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72].map((pt) => `${pt}pt`);

// Middle tones, readable on the light and the dark page
const TEXT_COLORS = [
  { label: "Grey", value: "#7b8798" },
  { label: "Red", value: "#dc4c4c" },
  { label: "Orange", value: "#d9730d" },
  { label: "Gold", value: "#b7860b" },
  { label: "Green", value: "#2e9e6b" },
  { label: "Teal", value: "#1795a8" },
  { label: "Blue", value: "#3b82d6" },
  { label: "Purple", value: "#8b6fe0" },
  { label: "Pink", value: "#d6538f" },
];
const HIGHLIGHTS = [
  { label: "Yellow", value: "#fff3a3" },
  { label: "Green", value: "#c9f2d0" },
  { label: "Blue", value: "#cfe3f6" },
  { label: "Pink", value: "#fbd3e4" },
  { label: "Orange", value: "#ffdcb5" },
  { label: "Purple", value: "#e2d9fb" },
  { label: "Grey", value: "#dde3ea" },
];
const ALIGNMENTS = [
  { value: "left", label: "Align left", icon: AlignLeft },
  { value: "center", label: "Center", icon: AlignCenter },
  { value: "right", label: "Align right", icon: AlignRight },
  { value: "justify", label: "Justify", icon: AlignJustify },
] as const;
const IMAGE_WIDTHS = [
  { label: "Original size", value: "" },
  { label: "Small", value: "25%" },
  { label: "Medium", value: "50%" },
  { label: "Large", value: "75%" },
  { label: "Full width", value: "100%" },
];

const SELECT = "rounded border border-transparent bg-transparent px-1 py-1 text-xs text-ink hover:bg-surface-muted";
/** Compares fonts and sizes however the browser quoted them */
const plain = (value: string) => value.replace(/["']/g, "").toLowerCase();

type Chain = () => ReturnType<Editor["chain"]>;
interface ControlProps {
  editor: Editor;
  chain: Chain;
}

/** A list of choices. A pasted value that isn't one of them is added, so the box never shows a wrong one. */
function StyleSelect({
  label,
  empty,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  empty: string;
  value: string;
  options: Array<{ label: string; value: string }>;
  onChange: (value: string | null) => void;
  className: string;
}) {
  const known = options.find((o) => plain(o.value) === plain(value));
  return (
    <select
      aria-label={label}
      title={label}
      value={known?.value ?? value}
      onChange={(e) => onChange(e.target.value || null)}
      className={`${SELECT} ${className}`}
    >
      <option value="">{empty}</option>
      {value && !known && <option value={value}>{value.split(",")[0].replace(/["']/g, "")}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function FontControls({ editor, chain }: ControlProps) {
  const { font, size } = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      font: String(e.getAttributes("textStyle").fontFamily ?? ""),
      size: String(e.getAttributes("textStyle").fontSize ?? ""),
    }),
  });
  const setStyle = (attrs: Record<string, string | null>) => chain().setMark("textStyle", attrs).removeEmptyTextStyle().run();
  return (
    <>
      <StyleSelect label="Font" empty="Default font" value={font} options={FONTS} onChange={(fontFamily) => setStyle({ fontFamily })} className="w-[112px]" />
      <StyleSelect
        label="Font size"
        empty="Size"
        value={size}
        options={FONT_SIZES.map((s) => ({ label: s.replace("pt", ""), value: s }))}
        onChange={(fontSize) => setStyle({ fontSize })}
        className="w-[58px]"
      />
    </>
  );
}

function ColorButton({
  label,
  icon: Icon,
  current,
  colors,
  clearLabel,
  onPick,
}: {
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  current: string;
  colors: Array<{ label: string; value: string }>;
  clearLabel: string;
  onPick: (color: string | null) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const pick = (color: string | null) => {
    setAnchor(null);
    onPick(color);
  };
  return (
    <>
      <ToolbarButton label={label} aria-haspopup="dialog" aria-expanded={Boolean(anchor)} onClick={(e) => setAnchor(e.currentTarget)}>
        <span className="flex flex-col items-center">
          <Icon size={14} />
          <span className="mt-px h-[3px] w-3.5 rounded-sm bg-border-strong" style={current ? { backgroundColor: current } : undefined} />
        </span>
        <ChevronDown size={11} />
      </ToolbarButton>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        disableRestoreFocus
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        <div role="group" aria-label={label} className="w-[190px] p-3">
          <div className="grid grid-cols-5 gap-2">
            {colors.map((c) => (
              <button
                key={c.value}
                type="button"
                title={c.label}
                aria-label={c.label}
                aria-pressed={current === c.value}
                onClick={() => pick(c.value)}
                className="flex h-6 w-6 items-center justify-center rounded-full border border-border-strong text-[#0a2540] transition hover:scale-110"
                style={{ backgroundColor: c.value }}
              >
                {current === c.value && <Check size={13} />}
              </button>
            ))}
          </div>
          <button type="button" className="btn-ghost mt-2 w-full text-xs" onClick={() => pick(null)}>{clearLabel}</button>
        </div>
      </Popover>
    </>
  );
}

export function TextEffectControls({ editor, chain }: ControlProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      subscript: e.isActive("subscript"),
      superscript: e.isActive("superscript"),
      color: String(e.getAttributes("textStyle").color ?? ""),
      highlight: String(e.getAttributes("highlight").color ?? ""),
    }),
  });
  return (
    <>
      <ToolbarButton label="Subscript" active={state.subscript} onClick={() => chain().unsetSuperscript().toggleSubscript().run()}>
        <Subscript size={15} />
      </ToolbarButton>
      <ToolbarButton label="Superscript" active={state.superscript} onClick={() => chain().unsetSubscript().toggleSuperscript().run()}>
        <Superscript size={15} />
      </ToolbarButton>
      <ColorButton
        label="Text color"
        icon={Baseline}
        current={state.color}
        colors={TEXT_COLORS}
        clearLabel="Automatic"
        onPick={(color) => chain().setMark("textStyle", { color }).removeEmptyTextStyle().run()}
      />
      <ColorButton
        label="Highlight"
        icon={Highlighter}
        current={state.highlight}
        colors={HIGHLIGHTS}
        clearLabel="No highlight"
        onPick={(color) => (color ? chain().setMark("highlight", { color }).run() : chain().unsetMark("highlight").run())}
      />
      <ToolbarButton
        label="Clear formatting"
        onClick={() => {
          const all = chain();
          // Links stay: they are content, not formatting
          for (const mark of ["bold", "italic", "underline", "strike", "code", "textStyle", "highlight", "subscript", "superscript"]) {
            all.unsetMark(mark);
          }
          for (const block of ["paragraph", "heading"]) all.resetAttributes(block, ["textAlign", "indent", "lineHeight"]);
          all.run();
        }}
      >
        <RemoveFormatting size={15} />
      </ToolbarButton>
    </>
  );
}

export function ParagraphControls({ editor, chain }: ControlProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const block = e.isActive("heading") ? "heading" : "paragraph";
      return {
        align: ALIGNMENTS.find((a) => e.isActive({ textAlign: a.value }))?.value ?? "left",
        lineHeight: (e.getAttributes(block).lineHeight as string | null) ?? null,
        // The list the cursor is in, whichever is closest
        listItem: (() => {
          const { $from } = e.state.selection;
          for (let d = $from.depth; d > 0; d--) {
            const { name } = $from.node(d).type;
            if (name === "listItem" || name === "taskItem") return name;
          }
          return null;
        })(),
      };
    },
  });
  /** Keeps a font or color picked for the next words, which a change to the paragraph would drop */
  const run = (change: (c: ReturnType<Chain>) => ReturnType<Chain>) => {
    const { storedMarks } = editor.state;
    change(chain()).run();
    if (storedMarks) editor.view.dispatch(editor.state.tr.setStoredMarks(storedMarks));
  };
  const indent = (by: 1 | -1) => {
    const { listItem } = state;
    if (!listItem) run((c) => c.changeIndent(by));
    else if (by === 1) run((c) => c.sinkListItem(listItem));
    else run((c) => c.liftListItem(listItem));
  };
  return (
    <>
      {ALIGNMENTS.map(({ value, label, icon: Icon }) => (
        <ToolbarButton key={value} label={label} active={state.align === value} onClick={() => run((c) => c.setTextAlign(value))}>
          <Icon size={15} />
        </ToolbarButton>
      ))}
      <ToolbarButton label="Decrease indent" onClick={() => indent(-1)}>
        <IndentDecrease size={15} />
      </ToolbarButton>
      <ToolbarButton label="Increase indent" onClick={() => indent(1)}>
        <IndentIncrease size={15} />
      </ToolbarButton>
      <ToolbarButton label="Line spacing" aria-haspopup="menu" aria-expanded={Boolean(anchor)} onClick={(e) => setAnchor(e.currentTarget)}>
        <UnfoldVertical size={15} />
        <ChevronDown size={11} />
      </ToolbarButton>
      <Menu open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} disableRestoreFocus>
        {[null, ...LINE_HEIGHTS].map((height) => (
          <MenuItem
            key={height ?? "normal"}
            dense
            selected={state.lineHeight === height}
            onClick={() => {
              setAnchor(null);
              run((c) => c.setLineSpacing(height));
            }}
          >
            {height ?? "Normal"}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

export function InsertControls({ editor, chain }: ControlProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ src: "", alt: "", width: "" });
  const isImage = useEditorState({ editor, selector: ({ editor: e }) => e.isActive("image") });
  const src = form.src.trim();

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!isImageAddress(src)) return;
    setOpen(false);
    const attrs = { src, alt: form.alt.trim() || null, width: form.width || null };
    if (isImage) chain().updateAttributes("image", attrs).run();
    else chain().insertContent({ type: "image", attrs }).run();
  }

  return (
    <>
      <ToolbarButton
        label={isImage ? "Change picture" : "Insert picture"}
        active={isImage}
        onClick={() => {
          const now = isImage ? editor.getAttributes("image") : {};
          setForm({ src: now.src ?? "", alt: now.alt ?? "", width: now.width ?? "" });
          setOpen(true);
        }}
      >
        <ImagePlus size={15} />
      </ToolbarButton>
      <ToolbarButton label="Page break (Ctrl+Enter)" onClick={() => chain().insertPageBreak().run()}>
        <SeparatorHorizontal size={15} />
      </ToolbarButton>

      <Modal open={open} onClose={() => setOpen(false)} title="Picture" description="Use the web address of a picture that everyone here can open.">
        <form onSubmit={save} className="space-y-4">
          <div>
            <label htmlFor="page-image" className="mb-1 block text-xs font-medium text-ink-secondary">Address</label>
            <input
              id="page-image"
              autoFocus
              className="input-field"
              placeholder="https://example.com/picture.png"
              value={form.src}
              onChange={(e) => setForm({ ...form, src: e.target.value })}
            />
            {src && !isImageAddress(src) && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">The address must start with https:// or http://</p>
            )}
          </div>
          <div>
            <label htmlFor="page-image-alt" className="mb-1 block text-xs font-medium text-ink-secondary">Description, for people who can&apos;t see it</label>
            <input id="page-image-alt" className="input-field" value={form.alt} onChange={(e) => setForm({ ...form, alt: e.target.value })} />
          </div>
          <div>
            <label htmlFor="page-image-width" className="mb-1 block text-xs font-medium text-ink-secondary">Size</label>
            <select id="page-image-width" className="input-field" value={form.width} onChange={(e) => setForm({ ...form, width: e.target.value })}>
              {IMAGE_WIDTHS.map((w) => (
                <option key={w.value} value={w.value}>{w.label}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!isImageAddress(src)}>Save Picture</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function WordCount({ editor }: { editor: Editor }) {
  const { words, characters } = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const text = e.state.doc.textBetween(0, e.state.doc.content.size, "\n", " ");
      return { words: text.match(/\S+/g)?.length ?? 0, characters: text.replace(/\n/g, "").length };
    },
  });
  return (
    <p className="mt-8 border-t border-border pt-3 text-xs text-ink-muted">
      {words.toLocaleString()} {words === 1 ? "word" : "words"} · {characters.toLocaleString()} {characters === 1 ? "character" : "characters"}
    </p>
  );
}
