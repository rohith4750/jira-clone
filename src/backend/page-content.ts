import { isImageAddress, isImageWidth, isSafeStyleValue, LINE_HEIGHTS, MAX_INDENT, TEXT_ALIGNMENTS } from "@/shared/page-formats";
import { isSafeLink } from "@/shared/links";
import type { PageContent } from "@/shared/types/api";

const MAX_BYTES = 1024 * 1024;
const MAX_DEPTH = 80;

const NODE_TYPES = new Set([
  "paragraph",
  "text",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "taskList",
  "taskItem",
  "blockquote",
  "codeBlock",
  "hardBreak",
  "horizontalRule",
  "table",
  "tableRow",
  "tableHeader",
  "tableCell",
  "pageBreak",
  "image",
]);
const MARK_TYPES = new Set(["bold", "italic", "underline", "strike", "code", "link", "textStyle", "highlight", "subscript", "superscript"]);

export const EMPTY_PAGE = { type: "doc", content: [{ type: "paragraph" }] };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isUnset = (value: unknown) => value === undefined || value === null;
const isOneOf = (list: readonly string[], value: unknown) => isUnset(value) || list.includes(value as string);

/** These values end up in the styles and addresses of the page that everyone opens. */
function hasSafeFormat(attrs: unknown, type: string): boolean {
  if (isUnset(attrs)) return type !== "image";
  if (!isObject(attrs)) return false;
  switch (type) {
    case "textStyle":
    case "highlight":
      return [attrs.color, attrs.fontFamily, attrs.fontSize].every((v) => isUnset(v) || isSafeStyleValue(v));
    case "paragraph":
    case "heading":
      return (
        isOneOf(TEXT_ALIGNMENTS, attrs.textAlign) &&
        isOneOf(LINE_HEIGHTS, attrs.lineHeight) &&
        (isUnset(attrs.indent) || (Number.isInteger(attrs.indent) && Number(attrs.indent) >= 0 && Number(attrs.indent) <= MAX_INDENT))
      );
    case "image":
      return isImageAddress(attrs.src) && (isUnset(attrs.width) || isImageWidth(attrs.width));
    default:
      return true;
  }
}

/**
 * Checks a document from the editor and extracts its words for search. Only what the
 * editor can produce is accepted, so a page can't be saved that others can't open.
 */
export function readPageContent(
  doc: unknown
): { content: PageContent; text: string; error?: undefined } | { content?: undefined; error: string } {
  const invalid = { error: "This page has content that can't be saved." };
  if (!isObject(doc) || doc.type !== "doc" || !Array.isArray(doc.content)) return invalid;
  if (Buffer.byteLength(JSON.stringify(doc)) > MAX_BYTES) {
    return { error: "This page is too long to save. Split it into smaller pages." };
  }

  let text = "";
  const visit = (node: unknown, depth: number): boolean => {
    if (!isObject(node) || typeof node.type !== "string" || !NODE_TYPES.has(node.type) || depth > MAX_DEPTH) return false;
    if (!hasSafeFormat(node.attrs, node.type)) return false;

    const marks = node.marks ?? [];
    if (!Array.isArray(marks)) return false;
    for (const mark of marks) {
      if (!isObject(mark) || typeof mark.type !== "string" || !MARK_TYPES.has(mark.type)) return false;
      if (!hasSafeFormat(mark.attrs, mark.type)) return false;
      if (mark.type === "link" && !(isObject(mark.attrs) && isSafeLink(mark.attrs.href))) return false;
    }

    if (node.type === "text") {
      if (typeof node.text !== "string" || !node.text) return false;
      text += node.text;
    } else if (text && !text.endsWith("\n")) {
      text += "\n";
    }

    const children = node.content ?? [];
    return Array.isArray(children) && children.every((child) => visit(child, depth + 1));
  };

  return doc.content.every((node) => visit(node, 1)) ? { content: doc as PageContent, text: text.trim() } : invalid;
}
