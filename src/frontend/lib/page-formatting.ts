import { Extension, mergeAttributes, Node } from "@tiptap/core";
import { Highlight } from "@tiptap/extension-highlight";
import { Image } from "@tiptap/extension-image";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { isImageAddress, isImageWidth, isSafeStyleValue, LINE_HEIGHTS, MAX_INDENT, TEXT_ALIGNMENTS } from "@/shared/page-formats";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    blockFormat: {
      /** Moves the selected paragraphs in (1) or out (-1) by one step */
      changeIndent: (by: 1 | -1) => ReturnType;
      /** Null goes back to the normal spacing */
      setLineSpacing: (lineHeight: string | null) => ReturnType;
    };
    pageBreak: { insertPageBreak: () => ReturnType };
  }
}

const TEXT_BLOCKS = ["paragraph", "heading"];
/** Black is the normal text colour. Kept, it would make pasted text unreadable in dark mode. */
const NORMAL_COLORS = /^(black|windowtext|inherit|initial|currentcolor|#0{3}|#0{6}|rgb\(0, 0, 0\))$/i;

const styleAttribute = (name: "color" | "fontFamily" | "fontSize", css: string) => ({
  default: null,
  parseHTML: (el: HTMLElement) => {
    const value = el.style[name];
    return isSafeStyleValue(value) && !(name === "color" && NORMAL_COLORS.test(value)) ? value : null;
  },
  renderHTML: (attrs: Record<string, unknown>) => (attrs[name] ? { style: `${css}: ${attrs[name]}` } : {}),
});

const TextFormat = Extension.create({
  name: "textFormat",
  addGlobalAttributes: () => [
    {
      types: ["textStyle"],
      attributes: {
        color: styleAttribute("color", "color"),
        fontFamily: styleAttribute("fontFamily", "font-family"),
        fontSize: styleAttribute("fontSize", "font-size"),
      },
    },
  ],
});

/** Sets an attribute on every selected paragraph and heading. Lists have their own indent, so it skips them. */
function updateBlocks(
  state: EditorState,
  tr: Transaction,
  name: string,
  next: (current: unknown) => unknown,
  { skipLists = false } = {}
): boolean {
  let changed = false;
  for (const { $from, $to } of state.selection.ranges) {
    tr.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
      if (skipLists && ["listItem", "taskItem"].includes(node.type.name)) return false;
      if (!TEXT_BLOCKS.includes(node.type.name)) return true;
      const value = next(node.attrs[name]);
      if (value !== node.attrs[name]) {
        tr.setNodeAttribute(pos, name, value);
        changed = true;
      }
      return false;
    });
  }
  return changed;
}

const BlockFormat = Extension.create({
  name: "blockFormat",
  addGlobalAttributes: () => [
    {
      types: TEXT_BLOCKS,
      attributes: {
        indent: {
          default: 0,
          parseHTML: (el: HTMLElement) => Math.min(MAX_INDENT, Math.max(0, Math.trunc(Number(el.dataset.indent)) || 0)),
          renderHTML: ({ indent }: Record<string, unknown>) =>
            indent ? { "data-indent": indent, style: `margin-left: ${Number(indent) * 32}px` } : {},
        },
        lineHeight: {
          default: null,
          parseHTML: (el: HTMLElement) => LINE_HEIGHTS.find((h) => h === el.dataset.lineHeight) ?? null,
          renderHTML: ({ lineHeight }: Record<string, unknown>) =>
            lineHeight ? { "data-line-height": lineHeight, style: `line-height: ${lineHeight}` } : {},
        },
      },
    },
  ],
  addCommands: () => ({
    changeIndent:
      (by) =>
      ({ state, tr }) =>
        updateBlocks(state, tr, "indent", (now) => Math.min(MAX_INDENT, Math.max(0, Number(now) + by)), { skipLists: true }),
    setLineSpacing:
      (lineHeight) =>
      ({ state, tr }) =>
        updateBlocks(state, tr, "lineHeight", () => lineHeight),
  }),
  addKeyboardShortcuts() {
    // In lists, tables and code, Tab already has a job
    const indent = (by: 1 | -1) => () => {
      const { $from } = this.editor.state.selection;
      const inPlainText = TEXT_BLOCKS.includes($from.parent.type.name) && ["doc", "blockquote"].includes($from.node(-1).type.name);
      return inPlainText && this.editor.commands.changeIndent(by);
    };
    return { Tab: indent(1), "Shift-Tab": indent(-1) };
  },
});

const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-page-break": "" }), "Page break"],
  addCommands: () => ({
    insertPageBreak:
      () =>
      ({ commands }) =>
        commands.insertContent([{ type: "pageBreak" }, { type: "paragraph" }]),
  }),
  addKeyboardShortcuts() {
    return { "Mod-Enter": () => this.editor.commands.insertPageBreak() };
  },
});

/** A picture from the web. Copied from Word it points to a file on that computer, so it is left out. */
const PageImage = Image.extend({
  addAttributes: () => ({
    src: { default: null },
    alt: { default: null },
    width: {
      default: null,
      parseHTML: (el: HTMLElement) => (isImageWidth(el.getAttribute("width")) ? el.getAttribute("width") : null),
    },
  }),
  parseHTML: () => [{ tag: "img[src]", getAttrs: (el) => isImageAddress(el.getAttribute("src")) && null }],
  addInputRules: () => [],
}).configure({ HTMLAttributes: { referrerpolicy: "no-referrer" } });

const PageHighlight = Highlight.extend({
  addAttributes: () => ({
    color: {
      default: null,
      parseHTML: (el: HTMLElement) => {
        const color = el.dataset.color || el.style.backgroundColor;
        return isSafeStyleValue(color) ? color : null;
      },
      renderHTML: ({ color }: Record<string, unknown>) =>
        color ? { "data-color": color, style: `background-color: ${color}` } : {},
    },
  }),
});

/** Word-style formatting, on top of the basics in page-document.ts */
export const FORMATTING_EXTENSIONS = [
  TextStyle,
  TextFormat,
  PageHighlight,
  Subscript,
  Superscript,
  TextAlign.configure({ types: TEXT_BLOCKS, alignments: [...TEXT_ALIGNMENTS] }),
  BlockFormat,
  PageBreak,
  PageImage,
];
