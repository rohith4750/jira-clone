// Formatting that a page can store. The editor offers and pastes only this, and the server accepts only this.

export const TEXT_ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export const LINE_HEIGHTS = ["1", "1.15", "1.5", "2"] as const;
export const MAX_INDENT = 8;

/** A plain CSS value such as "#1a6fbe", "12pt" or "Georgia, serif". Nothing that could load a file or add a rule. */
export function isSafeStyleValue(value: unknown): value is string {
  return typeof value === "string" && /^[\p{L}\p{N}\s#%.,()'"+/_-]{1,200}$/u.test(value) && !/url|expression|image/i.test(value);
}

export function isImageAddress(src: unknown): src is string {
  return typeof src === "string" && src.length <= 2000 && /^https?:\/\/[^\s/]/i.test(src);
}

/** A share of the page width, such as "50%" */
export function isImageWidth(width: unknown): width is string {
  return typeof width === "string" && /^(100|[1-9]\d?)%$/.test(width);
}
