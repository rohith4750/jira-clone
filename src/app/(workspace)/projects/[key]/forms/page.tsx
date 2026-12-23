"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MenuItem, TextField } from "@mui/material";
import { Copy, ExternalLink, Inbox, Loader2, Plus, Trash2 } from "lucide-react";
import { useAddIntakeFormMutation, useDeleteIntakeFormMutation, useGetProjectQuery } from "@/frontend/api/services/projects-api";
import { roleAtLeast } from "@/shared/roles";
import { useAppActions } from "@/frontend/store/hooks";
import { ProjectHeader } from "@/frontend/components/projects/ProjectHeader";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { Modal } from "@/frontend/components/ui/Modal";

export default function ProjectFormsPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { toast } = useAppActions();

  const { currentData: project, isFetching, error: projectError } = useGetProjectQuery(projectKey);
  const loading = isFetching && !project;
  const [addForm] = useAddIntakeFormMutation();
  const [deleteForm] = useDeleteIntakeFormMutation();
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [defaultType, setDefaultType] = useState("BUG");
  const [defaultPriority, setDefaultPriority] = useState("MEDIUM");

  const { run, submit, isBusy } = useBusy();

  const canManage = roleAtLeast(project?.myRole, "MANAGER");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await addForm({
      projectKey,
      title,
      description,
      defaultType,
      defaultPriority,
      fieldsJson: JSON.stringify([
        { name: "steps", label: "Steps to Reproduce", type: "textarea", required: false },
        { name: "environment", label: "Environment", type: "text", required: false },
      ]),
    });
    if (error) return;
    toast("Intake form created!");
    setModalOpen(false);
    setTitle("");
    setDescription("");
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
              <Plus size={14} /> New Form
            </button>
          )
        }
      />

      <div className="mx-auto w-full max-w-5xl space-y-4 p-5 lg:p-6">
        <div>
          <h2 className="text-base font-bold text-ink">Shareable Intake Forms</h2>
          <p className="text-xs text-ink-muted">
            Collect bug reports, feature requests, or support tickets straight into {project.name} without requiring a login.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {project.intakeForms.map((form) => {
            const path = `/forms/${form.slug}`;
            return (
              <div key={form.id} className="card p-5 space-y-3 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                      <Inbox size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-ink">{form.title}</h3>
                      <p className="text-[11px] text-ink-muted">
                        Default: {form.defaultType} · {form.defaultPriority}
                      </p>
                    </div>
                  </div>
                  {canManage && (
                    <LoadingButton
                      loading={isBusy(`delete-${form.id}`)}
                      icon={<Trash2 size={14} />}
                      aria-label="Delete form"
                      onClick={() =>
                        run(`delete-${form.id}`, async () => {
                          const { error } = await deleteForm({ projectKey, id: form.id });
                          if (!error) toast("Form deleted");
                        })
                      }
                      className="text-ink-muted hover:text-red-600"
                    />
                  )}
                </div>

                <p className="flex-1 text-xs text-ink-secondary">{form.description}</p>

                <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
                  <span className="font-mono text-ink-muted">
                    {form.submissionsCount} submission{form.submissionsCount === 1 ? "" : "s"}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${window.location.origin}${path}`);
                        toast("Form link copied!", "info");
                      }}
                      className="btn-secondary py-1 px-2.5 text-xs"
                    >
                      <Copy size={12} /> Copy Link
                    </button>
                    <Link href={path} className="btn-primary py-1 px-2.5 text-xs">
                      <ExternalLink size={12} /> Open
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Intake Form">
        <form onSubmit={submit("create", handleCreate)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Form Title *</label>
            <input required className="input-field" placeholder="Customer Bug Report" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Description</label>
            <textarea rows={2} className="input-field" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              select
              fullWidth
              size="small"
              label="Default Type"
              value={defaultType}
              onChange={(e) => setDefaultType(e.target.value)}
            >
              <MenuItem value="BUG">Bug</MenuItem>
              <MenuItem value="TASK">Task</MenuItem>
              <MenuItem value="STORY">Story</MenuItem>
            </TextField>
            <TextField
              select
              fullWidth
              size="small"
              label="Default Priority"
              value={defaultPriority}
              onChange={(e) => setDefaultPriority(e.target.value)}
            >
              <MenuItem value="LOW">Low</MenuItem>
              <MenuItem value="MEDIUM">Medium</MenuItem>
              <MenuItem value="HIGH">High</MenuItem>
              <MenuItem value="CRITICAL">Critical</MenuItem>
            </TextField>
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <LoadingButton type="submit" loading={isBusy("create")} className="btn-primary">Create Form</LoadingButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
