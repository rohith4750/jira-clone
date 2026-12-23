"use client";

import React, { useEffect, useState } from "react";

const MAX_HIGHLIGHT = 300_000;

/** A file with line numbers, coloured once the highlighter has loaded. */
export function CodeView({ text, name }: { text: string; name: string }) {
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    setHtml(null);
    if (text.length > MAX_HIGHLIGHT) return;
    let current = true;
    void import("highlight.js/lib/common")
      .then(({ default: hljs }) => {
        const extension = name.includes(".") ? name.split(".").pop()!.toLowerCase() : name.toLowerCase();
        const language = { dockerfile: "bash", mjs: "javascript", cjs: "javascript", vue: "xml", prisma: "graphql" }[extension] ?? extension;
        // Its output is escaped
        if (current && hljs.getLanguage(language)) setHtml(hljs.highlight(text, { language }).value);
      })
      .catch(() => undefined); // Plain text is fine
    return () => {
      current = false;
    };
  }, [text, name]);

  const lineCount = text.replace(/\n$/, "").split("\n").length;
  return (
    <div className="flex overflow-x-auto font-mono text-xs leading-5">
      <pre aria-hidden className="sticky left-0 shrink-0 select-none border-r border-border bg-surface-elevated px-3 py-3 text-right text-ink-muted">
        {Array.from({ length: lineCount }, (_, i) => i + 1).join("\n")}
      </pre>
      <pre className="code-view flex-1 px-4 py-3 text-ink">
        {html === null ? <code>{text}</code> : <code dangerouslySetInnerHTML={{ __html: html }} />}
      </pre>
    </div>
  );
}
