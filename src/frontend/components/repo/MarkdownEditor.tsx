"use client";

import React, { useRef } from "react";
import { Bold, Code, Heading2, Italic, Link2, List, ListChecks, ListOrdered, Quote } from "lucide-react";

type Tool = { label: string; icon: typeof Bold } & ({ around: [string, string]; sample: string } | { before: (line: number) => string });

const TOOLS: Tool[] = [
  { label: "Heading", icon: Heading2, before: () => "## " },
  { label: "Bold", icon: Bold, around: ["**", "**"], sample: "bold text" },
  { label: "Italic", icon: Italic, around: ["_", "_"], sample: "italic text" },
  { label: "Bulleted list", icon: List, before: () => "- " },
  { label: "Numbered list", icon: ListOrdered, before: (line) => `${line + 1}. ` },
  { label: "Checklist", icon: ListChecks, before: () => "- [ ] " },
  { label: "Quote", icon: Quote, before: () => "> " },
  { label: "Code", icon: Code, around: ["`", "`"], sample: "code" },
  { label: "Link", icon: Link2, around: ["[", "](https://)"], sample: "link text" },
];

/** A text box whose buttons write Markdown, which is how GitHub stores descriptions */
export function MarkdownEditor({ id, value, onChange, maxLength, placeholder }: { id: string; value: string; onChange: (value: string) => void; maxLength: number; placeholder?: string }) {
  const box = useRef<HTMLTextAreaElement>(null);

  const apply = (tool: Tool) => {
    const el = box.current;
    if (!el) return;
    let start = el.selectionStart;
    let end = el.selectionEnd;
    let text: string;
    let select: [number, number];
    if ("around" in tool) {
      const inner = value.slice(start, end) || tool.sample;
      text = tool.around[0] + inner + tool.around[1];
      select = [start + tool.around[0].length, start + tool.around[0].length + inner.length];
    } else {
      // Whole lines, even when only part of one is selected
      start = value.lastIndexOf("\n", start - 1) + 1;
      const lineEnd = value.indexOf("\n", end);
      end = lineEnd === -1 ? value.length : lineEnd;
      text = value.slice(start, end).split("\n").map((line, i) => tool.before(i) + line).join("\n");
      select = [start + text.length, start + text.length];
    }
    const next = value.slice(0, start) + text + value.slice(end);
    if (next.length > maxLength) return;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(...select);
    });
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border-strong bg-surface-elevated focus-within:border-[var(--border-focus)] focus-within:ring-[3px] focus-within:ring-[#1a6fbe]/20">
      <div role="toolbar" aria-label="Formatting" aria-controls={id} className="flex flex-wrap gap-0.5 border-b border-border px-1.5 py-1">
        {TOOLS.map((tool) => (
          <button key={tool.label} type="button" title={tool.label} aria-label={tool.label} onClick={() => apply(tool)} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-muted hover:text-ink">
            <tool.icon size={16} />
          </button>
        ))}
      </div>
      <textarea
        ref={box}
        id={id}
        rows={9}
        maxLength={maxLength}
        placeholder={placeholder}
        className="block w-full resize-y bg-transparent px-3 py-2.5 text-[13px] leading-6 text-ink placeholder:text-ink-muted focus:outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
