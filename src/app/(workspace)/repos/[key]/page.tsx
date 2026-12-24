"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, File, FileQuestion, Folder } from "lucide-react";
import { useGetRepoContentsQuery } from "@/frontend/api/services/repo-api";
import { CodeView } from "@/frontend/components/repo/CodeView";
import { NewBranchButton } from "@/frontend/components/repo/NewBranchButton";
import { CommandBlock } from "@/frontend/components/repo/PushGuide";
import { BranchSelect, CommitRow, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { GithubHtml } from "@/frontend/components/repo/RepoText";
import type { RepoContents } from "@/shared/types/repo";
import { cn, formatFileSize } from "@/shared/utils";

export default function RepoFilesPage() {
  const repo = useRepo();
  const router = useRouter();
  const params = useSearchParams();
  const ref = params.get("ref") || repo.defaultBranch;
  const path = params.get("path") ?? "";
  const { currentData, error } = useGetRepoContentsQuery({ key: repo.projectKey, ref, path }, { skip: repo.branches.length === 0 });

  const hrefFor = (nextPath: string, nextRef = ref) => {
    const query = new URLSearchParams();
    if (nextRef !== repo.defaultBranch) query.set("ref", nextRef);
    if (nextPath) query.set("path", nextPath);
    return `/repos/${repo.projectKey}${query.size > 0 ? `?${query}` : ""}`;
  };

  if (repo.branches.length === 0) {
    return (
      <div className="card p-6 text-sm text-ink-secondary">
        <h2 className="mb-2 font-bold text-ink">This repository is empty</h2>
        <p className="mb-3">Add code from your computer:</p>
        <CommandBlock label="Add code">{`git remote add origin ${repo.url}.git\ngit push -u origin main`}</CommandBlock>
      </div>
    );
  }

  const parts = path.split("/").filter(Boolean);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <BranchSelect value={ref} onChange={(branch) => router.push(hrefFor(path, branch))} />
        <nav aria-label="Folder" className="flex min-w-0 flex-wrap items-center gap-1 font-mono text-xs">
          <Link href={hrefFor("")} className="font-semibold text-ink hover:underline">{repo.name.split("/")[1]}</Link>
          {parts.map((part, i) => (
            <React.Fragment key={i}>
              <span className="text-ink-muted">/</span>
              <Link href={hrefFor(parts.slice(0, i + 1).join("/"))} className="text-ink-secondary hover:underline">{part}</Link>
            </React.Fragment>
          ))}
        </nav>
        <div className="ml-auto"><NewBranchButton from={ref} /></div>
      </div>
      {!currentData ? (
        <RepoStatus error={error} />
      ) : currentData.kind === "dir" ? (
        <FolderView contents={currentData} hrefFor={hrefFor} refName={ref} path={path} />
      ) : (
        <FileView key={currentData.path} file={currentData} refName={ref} />
      )}
    </>
  );
}

function FolderView({
  contents,
  hrefFor,
  refName,
  path,
}: {
  contents: Extract<RepoContents, { kind: "dir" }>;
  hrefFor: (path: string) => string;
  refName: string;
  path: string;
}) {
  const repo = useRepo();
  return (
    <>
      <section aria-label="Files" className="card overflow-hidden">
        {contents.lastCommit && (
          <div className="border-b border-border bg-surface-muted/60">
            <CommitRow commit={contents.lastCommit} projectKey={repo.projectKey} />
          </div>
        )}
        <ul className="divide-y divide-border">
          {path && (
            <li>
              <Link href={hrefFor(path.split("/").slice(0, -1).join("/"))} className="block px-5 py-2.5 text-[13px] text-ink-muted hover:bg-surface-muted">..</Link>
            </li>
          )}
          {contents.entries.map((entry) => {
            const Icon = entry.type === "dir" ? Folder : entry.type === "file" ? File : FileQuestion;
            const row = (
              <>
                <Icon size={15} className={cn("shrink-0", entry.type === "dir" ? "text-[#1a6fbe] dark:text-[#6face0]" : "text-ink-muted")} />
                <span className="min-w-0 flex-1 truncate text-ink">{entry.name}</span>
                {entry.type === "file" && <span className="text-xs text-ink-muted">{formatFileSize(entry.size)}</span>}
              </>
            );
            const style = "flex items-center gap-3 px-5 py-2.5 text-[13px]";
            return (
              <li key={entry.path}>
                {entry.type === "other" ? <span className={style}>{row}</span> : <Link href={hrefFor(entry.path)} className={cn(style, "hover:bg-surface-muted")}>{row}</Link>}
              </li>
            );
          })}
        </ul>
      </section>
      {contents.readme && (
        <section aria-label="Readme" className="card overflow-hidden">
          <h2 className="border-b border-border bg-surface-muted/60 px-5 py-3 text-[13px] font-bold text-ink">{contents.readme.name}</h2>
          <GithubHtml className="p-5" html={contents.readme.html} base={{ repo: repo.name, ref: refName, path: path ? `${path}/` : "" }} />
        </section>
      )}
    </>
  );
}

function FileView({ file, refName }: { file: Extract<RepoContents, { kind: "file" }>; refName: string }) {
  const repo = useRepo();
  const [showCode, setShowCode] = useState(!file.html && !file.image);
  const hasPreview = Boolean(file.html || file.image);
  return (
    <section aria-label={file.name} className="card overflow-hidden">
      <div className="flex items-center gap-2 border-b border-border bg-surface-muted/60 px-5 py-2 text-[13px]">
        <span className="font-mono font-semibold text-ink">{file.name}</span>
        <span className="flex-1 text-ink-muted">{formatFileSize(file.size)}</span>
        {hasPreview && file.text !== null && (
          <button type="button" className="btn-ghost text-xs" onClick={() => setShowCode(!showCode)}>{showCode ? "Preview" : "Code"}</button>
        )}
        <a href={file.url} target="_blank" rel="noreferrer" className="btn-ghost text-xs"><ExternalLink size={13} /> GitHub</a>
      </div>
      {!showCode && file.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={file.image} alt={file.name} className="mx-auto max-w-full p-6" />
      ) : !showCode && file.html ? (
        <GithubHtml className="p-5" html={file.html} base={{ repo: repo.name, ref: refName, path: file.path }} />
      ) : file.text !== null ? (
        <CodeView text={file.text} name={file.name} />
      ) : (
        <p className="px-4 py-10 text-center text-sm text-ink-muted">This file is binary or too large to show here.</p>
      )}
    </section>
  );
}
