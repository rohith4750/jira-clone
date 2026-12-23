"use client";

import React, { useState } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { useGetPossibleReviewersQuery } from "@/frontend/api/services/repo-api";
import { useRepo } from "@/frontend/components/repo/RepoParts";
import { Avatar } from "@/frontend/components/ui/Badges";
import type { PullReviewer } from "@/shared/types/repo";
import { cn } from "@/shared/utils";

const STATUS = {
  PENDING: { label: "Waiting", icon: Clock, style: "text-ink-muted" },
  APPROVED: { label: "Approved", icon: CheckCircle2, style: "text-emerald-700 dark:text-emerald-300" },
  CHANGES_REQUESTED: { label: "Asked for changes", icon: XCircle, style: "text-red-700 dark:text-red-300" },
} as const;

export function ReviewerList({ reviewers }: { reviewers: PullReviewer[] }) {
  if (reviewers.length === 0) return <p className="text-xs text-ink-muted">No reviewers yet.</p>;
  return (
    <ul className="space-y-2">
      {reviewers.map(({ user, status, isOutdated }) => {
        const { label, icon: Icon, style } = STATUS[status];
        return (
          <li key={user.id} className="flex items-center gap-2 text-xs">
            <Avatar name={user.name} color={user.avatarColor} />
            <span className="min-w-0 flex-1 truncate font-medium text-ink">{user.name}</span>
            <span className={cn("flex items-center gap-1", style)}>
              <Icon size={13} /> {label}{isOutdated && " (older version)"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Ticks for everyone who may review this repository, without the author */
export function ReviewerPicker({ value, onChange, excludeId }: { value: string[]; onChange: (ids: string[]) => void; excludeId?: string }) {
  const repo = useRepo();
  const { data, isError } = useGetPossibleReviewersQuery(repo.projectKey);
  const [search, setSearch] = useState("");
  if (!data) return <p className="text-xs text-ink-muted">{isError ? "The list of people couldn't be loaded." : "Loading people…"}</p>;

  const people = data.filter((p) => p.id !== excludeId);
  if (people.length === 0) {
    return <p className="text-xs text-ink-secondary">Nobody else can review this code yet. Give people a role in the project&apos;s Settings, under Access.</p>;
  }
  const shown = people.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="space-y-2">
      {people.length > 6 && (
        <input type="search" aria-label="Find a person" placeholder="Find a person" className="input-field text-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
      )}
      <div role="group" aria-label="Reviewers" className="max-h-56 space-y-0.5 overflow-y-auto">
        {shown.map((person) => (
          <label key={person.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-ink hover:bg-surface-muted">
            <input
              type="checkbox"
              checked={value.includes(person.id)}
              onChange={(e) => onChange(e.target.checked ? [...value, person.id] : value.filter((id) => id !== person.id))}
            />
            <Avatar name={person.name} color={person.avatarColor} />
            <span className="truncate">{person.name}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="px-2 py-1.5 text-xs text-ink-muted">Nobody by that name.</p>}
      </div>
    </div>
  );
}
