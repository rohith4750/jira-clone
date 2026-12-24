"use client";

import React, { useState } from "react";
import { Box, Button, Card, CircularProgress, Divider, TextField, Typography } from "@mui/material";
import { FolderKanban, Plus, Search } from "lucide-react";
import {
  useCreateProjectMutation,
  useDeleteProjectMutation,
  useGetProjectsQuery,
  useUpdateProjectMutation,
} from "@/frontend/api/services/projects-api";
import { useAppActions, useCurrentUser } from "@/frontend/store/hooks";
import { ProjectCard } from "@/frontend/components/projects/ProjectCard";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { Modal } from "@/frontend/components/ui/Modal";
import { EmptyState, PageHeader } from "@/frontend/components/ui/PageParts";
import { DEFAULT_WORKFLOW_PRESETS, PROJECT_COLORS } from "@/shared/constants";
import { plural } from "@/shared/utils";
import type { ProjectSummaryDTO } from "@/shared/types";

const GRID = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3";

export default function ProjectsPage() {
  const { user } = useCurrentUser();
  const { toast } = useAppActions();
  const { data: projects = [], isLoading: loading, isError } = useGetProjectsQuery({});
  const [createProject, { isLoading: creating }] = useCreateProjectMutation();
  const [updateProject, { isLoading: updating }] = useUpdateProjectMutation();
  const [deleteProject, { isLoading: deleting }] = useDeleteProjectMutation();
  const confirm = useConfirm();
  const saving = creating || updating;
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  /** The project being edited, or null for a new one */
  const [editing, setEditing] = useState<ProjectSummaryDTO | null>(null);

  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [preset, setPreset] = useState<"pyticket" | "kanban" | "product">("pyticket");

  const canCreate = user?.role === "ADMIN" || user?.role === "MANAGER";
  const isAdmin = user?.role === "ADMIN";

  const q = search.trim().toLowerCase();
  const shown = projects.filter((p) => [p.name, p.key, p.lead.name].some((text) => text.toLowerCase().includes(q)));

  function openForm(project: ProjectSummaryDTO | null) {
    setEditing(project);
    setName(project?.name ?? "");
    setKey(project?.key ?? "");
    setDescription(project?.description ?? "");
    setColor(project?.color ?? PROJECT_COLORS[0]);
    setModalOpen(true);
  }

  function handleNameChange(val: string) {
    setName(val);
    // A project keeps its key: every ticket's key starts with it
    if (editing) return;
    if (!key || key === val.slice(0, key.length).toUpperCase().replace(/[^A-Z0-9]/g, "")) {
      const auto = val
        .split(" ")
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 4);
      setKey(auto || val.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3));
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (editing) {
      const { error } = await updateProject({ projectKey: editing.key, name: name.trim(), description, color });
      if (error) return;
      toast("Project updated");
      setModalOpen(false);
      return;
    }
    const { data: project } = await createProject({ name, key: key.toUpperCase(), description, color, preset });
    if (!project) return;
    toast(`Project ${project.name} created!`);
    setModalOpen(false);
  }

  async function handleDelete(project: ProjectSummaryDTO) {
    const confirmed = await confirm({
      title: `Delete ${project.name}?`,
      description: "This permanently deletes the project with its sprints, releases and docs. It can't be undone.",
      confirmLabel: "Delete project",
      tone: "danger",
    });
    if (!confirmed) return;
    const { error } = await deleteProject(project.key);
    if (!error) toast(`Deleted ${project.name}`);
  }

  return (
    <div className="page-body">
      <PageHeader
        title="Projects"
        description="See how each project is going, and open its board, backlog or docs."
        actions={
          <>
            {projects.length > 1 && (
              <>
                <span role="status" className="text-[13px] text-ink-muted">
                  {q ? `${shown.length} of ${plural(projects.length, "project")}` : plural(projects.length, "project")}
                </span>
                <div className="relative w-64">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                  <input className="input-field pl-8" aria-label="Find a project" placeholder="Find by name, key or lead…" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
              </>
            )}
            {canCreate && <button type="button" className="btn-primary" onClick={() => openForm(null)}><Plus size={15} /> Create project</button>}
          </>
        }
      />

      {loading ? (
        <div role="status" aria-label="Loading projects" className={GRID}>
          {[0, 1, 2].map((n) => <div key={n} className="card h-[205px] animate-pulse bg-surface-muted motion-reduce:animate-none" />)}
        </div>
      ) : shown.length > 0 ? (
        <div className={GRID}>
          {shown.map((p) => (
            <ProjectCard key={p.id} project={p} canManage={isAdmin} deleting={deleting} onEdit={() => openForm(p)} onDelete={() => handleDelete(p)} />
          ))}
        </div>
      ) : isError ? null : (
        <section className="card">
          {q ? (
            <EmptyState icon={Search} title={`No projects match “${search.trim()}”`} action={<button type="button" className="btn-secondary" onClick={() => setSearch("")}>Clear search</button>} />
          ) : (
            <EmptyState icon={FolderKanban} title="No projects yet">
              {canCreate ? "Create one to start planning work, or ask to be added to an existing one." : "Ask an admin or project manager to give you access to a project."}
            </EmptyState>
          )}
        </section>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Project" : "Create Project"}
        description={editing ? "The key can't change, because ticket keys start with it." : "Pick a workflow preset now — you can customize columns and rules anytime."}
        size="lg"
      >
        <Box component="form" onSubmit={handleSave} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "2fr 1fr" }, gap: 1.5 }}>
            <TextField
              label="Project Name"
              required
              size="small"
              placeholder="e.g., Mobile Scanner App"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
            />
            <TextField
              label="Key"
              required
              disabled={Boolean(editing)}
              size="small"
              slotProps={{ htmlInput: { maxLength: 8, style: { fontFamily: "var(--font-mono)", textTransform: "uppercase" } } }}
              placeholder="MSA"
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            />
          </Box>
          <TextField
            label="Description"
            multiline
            rows={2}
            size="small"
            placeholder="What is this team shipping?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, mb: 1, display: "block" }}>
              Project Color
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-lg transition ${color === c ? "ring-2 ring-offset-2 ring-[#1a6fbe] scale-105" : "opacity-80 hover:opacity-100"}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </Box>
          </Box>
          {!editing && <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Workflow Preset
            </Typography>
            {(Object.entries(DEFAULT_WORKFLOW_PRESETS) as Array<["pyticket" | "kanban" | "product", (typeof DEFAULT_WORKFLOW_PRESETS)["pyticket"]]>).map(
              ([k, p]) => (
                <Card
                  key={k}
                  onClick={() => setPreset(k)}
                  sx={{
                    p: 1.5,
                    cursor: "pointer",
                    borderColor: preset === k ? "primary.main" : "divider",
                    bgcolor: preset === k ? "action.hover" : "background.paper",
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{p.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{p.description}</Typography>
                </Card>
              )
            )}
          </Box>}
          <Divider />
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
            <Button variant="outlined" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving} startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}>
              {editing ? "Save Changes" : "Create Project"}
            </Button>
          </Box>
        </Box>
      </Modal>
    </div>
  );
}
