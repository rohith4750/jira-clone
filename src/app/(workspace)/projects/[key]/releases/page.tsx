"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Loader2, Plus, Rocket, Tag } from "lucide-react";
import {
  useCreateReleaseMutation,
  useGetProjectQuery,
  useGetReleasesQuery,
  useUpdateReleaseMutation,
} from "@/frontend/api/services/projects-api";
import { roleAtLeast } from "@/shared/roles";
import { useAppActions } from "@/frontend/store/hooks";
import { ProjectHeader } from "@/frontend/components/projects/ProjectHeader";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { Avatar, StatusPill, TypeIcon } from "@/frontend/components/ui/Badges";
import { Modal } from "@/frontend/components/ui/Modal";
import { PyDatePicker } from "@/frontend/components/ui/PyDatePicker";
import { cn, formatShortDate } from "@/shared/utils";
import type { ReleaseWithTickets } from "@/shared/types/api";

export default function ReleasesPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { toast, openTicket } = useAppActions();
  const confirm = useConfirm();

  const { currentData: project, isFetching: projectFetching, error: projectError } = useGetProjectQuery(projectKey);
  const { currentData: releases = [], isLoading: releasesLoading } = useGetReleasesQuery(projectKey);
  const loading = (projectFetching && !project) || releasesLoading;
  const [createRelease] = useCreateReleaseMutation();
  const [updateRelease] = useUpdateReleaseMutation();
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [releaseDate, setReleaseDate] = useState("");

  const { run, submit, isBusy } = useBusy();

  const canManage = roleAtLeast(project?.myRole, "MANAGER");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await createRelease({ projectKey, name, description, releaseDate: releaseDate || null });
    if (error) return;
    toast(`Release ${name} created!`);
    setModalOpen(false);
    setName("");
    setDescription("");
    setReleaseDate("");
  }

  async function handleShipRelease(r: ReleaseWithTickets) {
    if (!(await confirm({ title: `Release ${r.name}?`, description: "It will be marked as released, with today as its date.", confirmLabel: "Mark as released", icon: Rocket }))) return;
    const { error } = await updateRelease({ id: r.id, status: "RELEASED" });
    if (!error) toast(`🎉 ${r.name} shipped!`);
  }

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <MissingRecord what="Project" error={projectError} />;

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
                      <LoadingButton
                        loading={isBusy(`ship-${rel.id}`)}
                        icon={<Rocket size={13} />}
                        onClick={() => run(`ship-${rel.id}`, () => handleShipRelease(rel))}
                        className="btn-primary py-1.5 text-xs"
                      >
                        Ship Release
                      </LoadingButton>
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
        <form onSubmit={submit("create", handleCreate)} className="space-y-4">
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
            <LoadingButton type="submit" loading={isBusy("create")} className="btn-primary">Create Release</LoadingButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
