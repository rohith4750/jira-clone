"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Loader2, Plus, Rocket, Tag } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ProjectHeader } from "@/components/projects/ProjectHeader";
import { Avatar, StatusPill, TypeIcon } from "@/components/ui/Badges";
import { Modal } from "@/components/ui/Modal";
import { PyDatePicker } from "@/components/ui/PyDatePicker";
import { cn, formatShortDate } from "@/lib/utils";
import type { TicketType } from "@prisma/client";
import type { ReleaseDTO, SafeUser, WorkflowStatusDTO } from "@/types";

interface ReleaseWithTickets extends ReleaseDTO {
  tickets: Array<{
    id: string;
    key: string;
    title: string;
    type: TicketType;
    storyPoints: number | null;
    status: WorkflowStatusDTO;
    assignee: SafeUser | null;
  }>;
}

export default function ReleasesPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { user, toast, openTicket, ticketRefreshToken } = useApp();

  const [project, setProject] = useState<{ id: string; key: string; name: string; color: string; description: string } | null>(null);
  const [releases, setReleases] = useState<ReleaseWithTickets[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [releaseDate, setReleaseDate] = useState("");

  const canManage = user?.role === "ADMIN" || user?.role === "MANAGER";

  const loadData = useCallback(async () => {
    try {
      const [pRes, rRes] = await Promise.all([
        fetch(`/api/projects/${projectKey}`, { cache: "no-store" }),
        fetch(`/api/projects/${projectKey}/releases`, { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pd = await pRes.json();
        setProject(pd.project);
      }
      if (rRes.ok) {
        const rd = await rRes.json();
        setReleases(rd.releases || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    loadData();
  }, [loadData, ticketRefreshToken]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/projects/${projectKey}/releases`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description, releaseDate: releaseDate || null }),
    });
    if (res.ok) {
      toast(`Release ${name} created!`);
      setModalOpen(false);
      setName("");
      setDescription("");
      setReleaseDate("");
      loadData();
    } else {
      const d = await res.json();
      toast(d.error || "Failed to create release", "error");
    }
  }

  async function handleShipRelease(r: ReleaseWithTickets) {
    if (!confirm(`Mark ${r.name} as Released? This posts a Slack announcement if enabled.`)) return;
    const res = await fetch(`/api/releases/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RELEASED" }),
    });
    if (res.ok) {
      toast(`🎉 ${r.name} shipped!`);
      loadData();
    }
  }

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
          canManage && (
            <button type="button" onClick={() => setModalOpen(true)} className="btn-primary py-1.5 text-xs">
              <Plus size={14} /> New Release
            </button>
          )
        }
      />

      <div className="mx-auto w-full max-w-6xl space-y-5 p-5 lg:p-6">
        {releases.map((rel) => {
          const stats = rel.stats || { total: 0, done: 0, inProgress: 0, todo: 0, points: 0, completedPoints: 0 };
          const pctDone = stats.total > 0 ? (stats.done / stats.total) * 100 : 0;
          const pctInProg = stats.total > 0 ? (stats.inProgress / stats.total) * 100 : 0;

          return (
            <section key={rel.id} className="card overflow-hidden">
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <Tag size={16} className="text-brand-600" />
                      <h2 className="font-mono text-lg font-bold text-ink">{rel.name}</h2>
                      <span
                        className={cn(
                          "badge text-[10px] uppercase",
                          rel.status === "RELEASED" && "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
                          rel.status === "UNRELEASED" && "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
                          rel.status === "ARCHIVED" && "border-border bg-surface-muted text-ink-muted"
                        )}
                      >
                        {rel.status === "RELEASED" && <CheckCircle2 size={10} />}
                        {rel.status}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary">{rel.description || "No release notes yet."}</p>
                    <p className="text-[11px] text-ink-muted">
                      {rel.status === "RELEASED"
                        ? `Released on ${formatShortDate(rel.releasedAt)}`
                        : `Target date: ${formatShortDate(rel.releaseDate)}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right text-xs">
                      <p className="font-mono font-bold text-ink">
                        {stats.done}/{stats.total} shipped
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {stats.completedPoints}/{stats.points} pts
                      </p>
                    </div>
                    {canManage && rel.status === "UNRELEASED" && (
                      <button
                        type="button"
                        onClick={() => handleShipRelease(rel)}
                        className="btn-primary py-1.5 text-xs"
                      >
                        <Rocket size={13} /> Ship Release
                      </button>
                    )}
                  </div>
                </div>

                {/* Stacked progress bar */}
                <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div className="bg-emerald-500 transition-all" style={{ width: `${pctDone}%` }} />
                  <div className="bg-blue-500 transition-all" style={{ width: `${pctInProg}%` }} />
                </div>
                <div className="mt-2 flex items-center gap-4 text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Done ({stats.done})</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> In Progress ({stats.inProgress})</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" /> To Do ({stats.todo})</span>
                </div>
              </div>

              {rel.tickets.length > 0 && (
                <div className="border-t border-border divide-y divide-border bg-surface-muted/15">
                  {rel.tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openTicket(t.key)}
                      className="flex w-full items-center gap-2.5 px-5 py-2 text-left text-xs transition hover:bg-surface-muted/50"
                    >
                      <TypeIcon type={t.type} />
                      <span className="font-mono font-semibold text-ink-muted">{t.key}</span>
                      <span className="flex-1 truncate font-medium text-ink">{t.title}</span>
                      <StatusPill name={t.status.name} color={t.status.color} />
                      {t.assignee && (
                        <Avatar name={t.assignee.name} color={t.assignee.avatarColor} size="xs" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {releases.length === 0 && (
          <div className="card p-10 text-center">
            <Tag size={28} className="mx-auto text-brand-500" />
            <h3 className="mt-2 text-sm font-semibold text-ink">No releases created</h3>
            <p className="mt-1 text-xs text-ink-muted">Track what ships in each version of your product.</p>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Release">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Version Name *</label>
            <input required className="input-field font-mono" placeholder="v2.1.0" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Description / Release Notes</label>
            <textarea rows={3} className="input-field" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="pt-1">
            <PyDatePicker label="Target Release Date" value={releaseDate} onChange={setReleaseDate} />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Release</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
