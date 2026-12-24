"use client";

import React, { useState } from "react";
import { FileMinus2, FilePen, FilePlus2, FileSymlink, Search } from "lucide-react";
import { DiffStat } from "@/frontend/components/repo/RepoParts";
import type { DiffFile } from "@/shared/types/repo";

const ICONS: Record<string, { icon: typeof FilePen; style: string }> = {
  added: { icon: FilePlus2, style: "text-emerald-700 dark:text-emerald-300" },
  removed: { icon: FileMinus2, style: "text-red-700 dark:text-red-300" },
  renamed: { icon: FileSymlink, style: "text-violet-700 dark:text-violet-300" },
};
const CHANGED = { icon: FilePen, style: "text-amber-700 dark:text-amber-300" };

/** The changed files beside their changes. Choosing one jumps to it. On small screens the changes alone are enough. */
export function FileList({ files, onSelect }: { files: DiffFile[]; onSelect: (path: string) => void }) {
  const [search, setSearch] = useState("");
  const shown = files.filter((f) => f.path.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <aside aria-label="Changed files" className="card hidden max-h-[calc(100vh-97px)] flex-col overflow-hidden lg:sticky lg:top-5 lg:flex">
      <div className="space-y-3 border-b border-border p-4">
        <div className="flex items-center justify-between gap-3">
          {/* GitHub lists at most 300 files */}
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">Files <span className="count">{files.length >= 300 ? "300+" : files.length}</span></h3>
          <DiffStat additions={files.reduce((sum, f) => sum + f.additions, 0)} deletions={files.reduce((sum, f) => sum + f.deletions, 0)} />
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input className="input-field pl-8" aria-label="Filter files" placeholder="Filter files…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {shown.map((file) => {
          const { icon: Icon, style } = ICONS[file.status] ?? CHANGED;
          const nameStart = file.path.lastIndexOf("/") + 1;
          return (
            <li key={file.path}>
              <button type="button" title={`${file.path} (${file.status})`} onClick={() => onSelect(file.path)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition hover:bg-surface-muted">
                <Icon size={15} className={`shrink-0 ${style}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{file.path.slice(nameStart)}</span>
                  {nameStart > 0 && <span className="block truncate text-[11px] text-ink-muted">{file.path.slice(0, nameStart - 1)}</span>}
                </span>
                <DiffStat additions={file.additions} deletions={file.deletions} />
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-2 py-3 text-center text-xs text-ink-muted">No files match.</li>}
      </ul>
    </aside>
  );
}
