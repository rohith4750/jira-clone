"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ChevronDown, ChevronRight, Loader2, Plus, Zap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ProjectHeader } from "@/components/projects/ProjectHeader";
import { Avatar, StatusPill, StoryPointsBadge, TypeIcon } from "@/components/ui/Badges";
import type { SafeUser, WorkflowStatusDTO } from "@/types";

interface EpicNode {
  id: string;
  key: string;
  title: string;
  description: string;
  status: WorkflowStatusDTO;
  assignee: SafeUser | null;
  release: { id: string; name: string } | null;
  stats: {
    totalStories: number;
    doneStories: number;
    totalPoints: number;
    donePoints: number;
    progressPct: number;
  };
  epicKids: Array<{
    id: string;
    key: string;
    title: string;
    type: "STORY" | "TASK" | "BUG" | "EPIC" | "SUBTASK";
    storyPoints: number | null;
    status: WorkflowStatusDTO;
    assignee: SafeUser | null;
    sprint: { id: string; name: string } | null;
    subtasks: Array<{
      id: string;
      key: string;
      title: string;
      status: WorkflowStatusDTO;
      assignee: SafeUser | null;
    }>;
  }>;
}

export default function EpicsPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { user, openTicket, openCreateTicket, ticketRefreshToken } = useApp();

  const [project, setProject] = useState<{ id: string; key: string; name: string; color: string; description: string } | null>(null);
  const [epics, setEpics] = useState<EpicNode[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  const canEdit = user && user.role !== "VIEWER";

  const loadData = useCallback(async () => {
    try {
      const [pRes, eRes] = await Promise.all([
        fetch(`/api/projects/${projectKey}`, { cache: "no-store" }),
        fetch(`/api/projects/${projectKey}/epics`, { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pd = await pRes.json();
        setProject(pd.project);
      }
      if (eRes.ok) {
        const ed = await eRes.json();
        const list: EpicNode[] = ed.epics || [];
        setEpics(list);
        setExpanded((prev) => {
          const next = { ...prev };
          for (const e of list) if (next[e.id] === undefined) next[e.id] = true;
          return next;
        });
      }
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    loadData();
  }, [loadData, ticketRefreshToken]);

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <div className="p-10 text-center text-sm text-ink-muted">Project not found.</div>;

  return (
    <div className="flex flex-col min-h-full">
      <ProjectHeader
        projectKey={project.key}
        projectName={project.name}
        projectColor={project.color}
        description={project.description}
        actions={
          canEdit && (
            <button
              type="button"
              onClick={() => openCreateTicket({ projectId: project.id, type: "EPIC" })}
              className="btn-primary py-1.5 text-xs"
            >
              <Plus size={14} /> New Epic
            </button>
          )
        }
      />

      <div className="mx-auto w-full max-w-6xl space-y-5 p-5 lg:p-6">
        {epics.map((epic) => {
          const isOpen = Boolean(expanded[epic.id]);
          return (
            <section key={epic.id} className="card overflow-hidden">
              <div className="p-4 sm:p-5 bg-surface-elevated">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setExpanded((p) => ({ ...p, [epic.id]: !isOpen }))}
                      className="mt-0.5 text-ink-muted hover:text-ink"
                    >
                      {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
                          <Zap size={11} /> {epic.key}
                        </span>
                        <StatusPill name={epic.status.name} color={epic.status.color} />
                        {epic.release && (
                          <span className="badge border-border bg-surface-muted text-ink-secondary">
                            Release {epic.release.name}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openTicket(epic.key)}
                        className="mt-1.5 block text-left text-base font-bold text-ink hover:text-brand-600 dark:hover:text-brand-400"
                      >
                        {epic.title}
                      </button>
                      {epic.description && (
                        <p className="mt-1 text-xs text-ink-muted line-clamp-2">{epic.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="font-mono text-lg font-bold text-violet-600 dark:text-violet-400">
                        {epic.stats.progressPct}%
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {epic.stats.doneStories}/{epic.stats.totalStories} stories · {epic.stats.donePoints}/
                        {epic.stats.totalPoints} pts
                      </p>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openCreateTicket({ projectId: project.id, type: "STORY", epicId: epic.id })}
                        className="btn-secondary py-1.5 text-xs"
                      >
                        <Plus size={13} /> Add Story
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500 transition-all duration-500"
                    style={{ width: `${epic.stats.progressPct}%` }}
                  />
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-border bg-surface-muted/20 divide-y divide-border">
                  {epic.epicKids.map((story) => (
                    <div key={story.id} className="px-4 py-2.5 sm:px-6">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <TypeIcon type={story.type} />
                        <button
                          type="button"
                          onClick={() => openTicket(story.key)}
                          className="font-mono font-semibold text-ink-muted hover:text-brand-600"
                        >
                          {story.key}
                        </button>
                        <button
                          type="button"
                          onClick={() => openTicket(story.key)}
                          className="flex-1 truncate text-left font-medium text-ink hover:underline"
                        >
                          {story.title}
                        </button>
                        {story.sprint && (
                          <span className="hidden sm:inline text-[10px] text-ink-muted">
                            {story.sprint.name}
                          </span>
                        )}
                        <StoryPointsBadge points={story.storyPoints} />
                        <StatusPill name={story.status.name} color={story.status.color} />
                        {story.assignee && (
                          <Avatar name={story.assignee.name} color={story.assignee.avatarColor} size="xs" />
                        )}
                      </div>

                      {/* Nested Subtasks */}
                      {story.subtasks.length > 0 && (
                        <div className="ml-6 mt-2 space-y-1.5 border-l-2 border-border pl-3.5">
                          {story.subtasks.map((sub) => (
                            <div key={sub.id} className="flex items-center gap-2 text-[11px]">
                              <TypeIcon type="SUBTASK" size={12} />
                              <button
                                type="button"
                                onClick={() => openTicket(sub.key)}
                                className="font-mono text-ink-muted hover:text-brand-600"
                              >
                                {sub.key}
                              </button>
                              <button
                                type="button"
                                onClick={() => openTicket(sub.key)}
                                className={`flex-1 truncate text-left ${
                                  sub.status.category === "DONE" ? "line-through text-ink-muted" : "text-ink-secondary"
                                }`}
                              >
                                {sub.title}
                              </button>
                              <StatusPill name={sub.status.name} color={sub.status.color} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {epic.epicKids.length === 0 && (
                    <p className="px-6 py-4 text-xs text-ink-muted">No stories linked to this epic yet.</p>
                  )}
                </div>
              )}
            </section>
          );
        })}

        {epics.length === 0 && (
          <div className="card p-10 text-center">
            <Zap size={28} className="mx-auto text-violet-500" />
            <h3 className="mt-2 text-sm font-semibold text-ink">No Epics yet</h3>
            <p className="mt-1 text-xs text-ink-muted">
              Group related stories and subtasks into an Epic to track high-level progress.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
