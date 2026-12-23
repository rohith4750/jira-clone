"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useGetCommitQuery } from "@/frontend/api/services/repo-api";
import { DiffView } from "@/frontend/components/repo/DiffView";
import { RepoStatus, useRepo } from "@/frontend/components/repo/RepoParts";
import { TicketText } from "@/frontend/components/repo/RepoText";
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
      <section className="card p-4">
        <h2 className="text-base font-bold text-ink"><TicketText>{subject}</TicketText></h2>
        {details && <p className="mt-2 whitespace-pre-wrap text-[13px] text-ink-secondary"><TicketText>{details}</TicketText></p>}
        <p className="mt-3 text-xs text-ink-muted">
          {commit.author}
          {commit.date && ` · ${formatRelativeTime(commit.date)}`} · <a href={commit.url} target="_blank" rel="noreferrer" className="font-mono hover:underline">{commit.sha.slice(0, 12)}</a>
        </p>
      </section>
      <DiffView files={commit.files} />
    </>
  );
}
