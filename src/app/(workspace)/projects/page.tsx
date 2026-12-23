"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  LinearProgress,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { AlertOctagon, ArrowRight, Kanban, ListTodo, Pencil, Plus, Settings, Trash2 } from "lucide-react";
import {
  useCreateProjectMutation,
  useDeleteProjectMutation,
  useGetProjectsQuery,
  useUpdateProjectMutation,
} from "@/frontend/api/services/projects-api";
import { useAppActions, useCurrentUser } from "@/frontend/store/hooks";
import { Avatar } from "@/frontend/components/ui/Badges";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { Modal } from "@/frontend/components/ui/Modal";
import { DEFAULT_WORKFLOW_PRESETS, PROJECT_COLORS } from "@/shared/constants";
import type { ProjectSummaryDTO } from "@/shared/types";

export default function ProjectsPage() {
  const { user } = useCurrentUser();
  const { toast } = useAppActions();
  const { data: projects = [], isLoading: loading } = useGetProjectsQuery({});
  const [createProject, { isLoading: creating }] = useCreateProjectMutation();
  const [updateProject, { isLoading: updating }] = useUpdateProjectMutation();
  const [deleteProject, { isLoading: deleting }] = useDeleteProjectMutation();
  const confirm = useConfirm();
  const saving = creating || updating;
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
    const count = project.stats.totalTickets;
    const confirmed = await confirm({
      title: `Delete ${project.name}?`,
      description: `This permanently deletes the project with its ${count} ${count === 1 ? "ticket" : "tickets"}, sprints, releases and docs. It can't be undone.`,
      confirmLabel: "Delete project",
      tone: "danger",
    });
    if (!confirmed) return;
    const { error } = await deleteProject(project.key);
    if (!error) toast(`Deleted ${project.name}`);
  }

  return (
    <Box sx={{ maxWidth: 1280, mx: "auto", p: { xs: 2.5, lg: 3.5 }, display: "flex", flexDirection: "column", gap: 3 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Projects</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Every project ships with its own custom workflow, backlog, sprints, releases, and automation rules.
          </Typography>
        </Box>
        {canCreate && (
          <Button variant="contained" startIcon={<Plus size={15} />} onClick={() => openForm(null)}>
            Create Project
          </Button>
        )}
      </Box>

      {loading ? (
        <Box sx={{ display: "flex", height: 240, alignItems: "center", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      ) : (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr", xl: "repeat(3, 1fr)" }, gap: 2.5 }}>
          {projects.map((p) => (
            <Card key={p.id} sx={{ display: "flex", flexDirection: "column", "&:hover": { boxShadow: "0 4px 14px rgba(10,37,64,0.12)" } }}>
              <CardContent sx={{ p: 2.5, flex: 1, display: "flex", flexDirection: "column" }}>
                <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1.5 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0 }}>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: "10px",
                        bgcolor: p.color,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "0.82rem",
                        fontWeight: 800,
                        color: "#fff",
                        flexShrink: 0,
                      }}
                    >
                      {p.key.slice(0, 2)}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Link href={`/projects/${p.key}/board`} className="block truncate text-base font-bold text-ink hover:text-[#1a6fbe]">
                        {p.name}
                      </Link>
                      <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "text.secondary" }}>
                        {p.key}
                      </Typography>
                    </Box>
                  </Box>
                  <Box sx={{ display: "flex", flexShrink: 0 }}>
                    {isAdmin && (
                      <>
                        <Tooltip title="Edit project" arrow>
                          <IconButton aria-label={`Edit ${p.name}`} size="small" onClick={() => openForm(p)}>
                            <Pencil size={16} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete project" arrow>
                          <span>
                            <IconButton aria-label={`Delete ${p.name}`} size="small" disabled={deleting} onClick={() => handleDelete(p)} sx={{ "&:hover": { color: "error.main" } }}>
                              <Trash2 size={16} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </>
                    )}
                    <Tooltip title="Workflow & Settings" arrow>
                      <IconButton component={Link} href={`/projects/${p.key}/settings`} size="small">
                        <Settings size={16} />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </Box>

                <Typography variant="caption" color="text.secondary" sx={{ mt: 1.5, flex: 1, lineHeight: 1.55 }}>
                  {p.description || "No description provided."}
                </Typography>

                <Box sx={{ mt: 2, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.5 }}>
                  {p.statuses.map((s, idx) => (
                    <React.Fragment key={s.id}>
                      <Chip
                        size="small"
                        variant="outlined"
                        label={s.name}
                        icon={<Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: s.color, ml: 0.75 }} />}
                        sx={{ height: 20, fontSize: "0.62rem" }}
                      />
                      {idx < p.statuses.length - 1 && <ArrowRight size={9} className="text-ink-muted shrink-0" />}
                    </React.Fragment>
                  ))}
                </Box>

                <Box sx={{ mt: 2.25 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem", mb: 0.75 }}>
                    <span className="text-ink-muted">{p.stats.doneTickets} / {p.stats.totalTickets} tickets done</span>
                    <span className="font-mono font-bold text-ink">{p.stats.progressPct}%</span>
                  </Box>
                  <LinearProgress variant="determinate" value={p.stats.progressPct} sx={{ height: 6 }} />
                </Box>

                <Divider sx={{ my: 2 }} />

                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                    <Avatar name={p.lead.name} color={p.lead.avatarColor} size="xs" />
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {p.lead.name}
                    </Typography>
                    {p.stats.blockedTickets > 0 && (
                      <Chip
                        size="small"
                        color="error"
                        icon={<AlertOctagon size={10} style={{ color: "#fff", marginLeft: 5 }} />}
                        label={p.stats.blockedTickets}
                        sx={{ height: 18, fontSize: "0.62rem", fontWeight: 700 }}
                      />
                    )}
                  </Box>
                  <Box sx={{ display: "flex", gap: 0.75 }}>
                    <Button component={Link} href={`/projects/${p.key}/backlog`} size="small" color="inherit" startIcon={<ListTodo size={13} />} sx={{ fontSize: "0.72rem" }}>
                      Backlog
                    </Button>
                    <Button component={Link} href={`/projects/${p.key}/board`} variant="contained" size="small" startIcon={<Kanban size={13} />} sx={{ fontSize: "0.72rem" }}>
                      Board
                    </Button>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          ))}
        </Box>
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
    </Box>
  );
}
