"use client";

import React from "react";
import { useParams } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { useGetCommitQuery } from "@/frontend/api/services/repo-api";
import { DiffView, FilesHeading } from "@/frontend/components/repo/DiffView";
import { authorColor, RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { TicketText } from "@/frontend/components/repo/RepoText";
import { Avatar } from "@/frontend/components/ui/Badges";
import { formatRelativeTime } from "@/shared/utils";

export default function CommitPage() {
  const repo = useRepo();
  const { sha } = useParams<{ sha: string }>();
  const { currentData: commit, error } = useGetCommitQuery({ key: repo.projectKey, sha });
  if (!commit) return <RepoStatus error={error} />;

  const [subject, ...rest] = commit.message.split("\n");
  const details = rest.join("\n").trim();
  return (
    <>
      <header className="space-y-3">
        <div className="flex flex-wrap items-start gap-3">
          <h2 className="min-w-0 flex-1 basis-full break-words text-2xl font-bold leading-8 text-ink sm:basis-0"><TicketText>{subject}</TicketText></h2>
          <a href={commit.url} target="_blank" rel="noreferrer" className="btn-secondary"><ExternalLink size={14} /> Open on GitHub</a>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] text-ink-muted">
          <Avatar name={commit.author} color={authorColor(commit.author)} />
          <span><strong className="font-semibold text-ink">{commit.author}</strong>{commit.date && ` committed ${formatRelativeTime(commit.date)}`}</span>
          <span className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink-secondary">{commit.sha.slice(0, 7)}</span>
        </div>
      </header>
      {details && <p className="card whitespace-pre-wrap break-words p-5 text-sm leading-6 text-ink-secondary"><TicketText>{details}</TicketText></p>}
      <FilesHeading files={commit.files} />
      <DiffView files={commit.files} />
    </>
  );
}
