"use client";

import React, { useCallback, useEffect, useState } from "react";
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
import { AlertOctagon, ArrowRight, Kanban, ListTodo, Plus, Settings } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Avatar } from "@/components/ui/Badges";
import { Modal } from "@/components/ui/Modal";
import { DEFAULT_WORKFLOW_PRESETS, PROJECT_COLORS } from "@/lib/constants";
import type { ProjectSummaryDTO } from "@/types";

export default function ProjectsPage() {
  const { user, toast } = useApp();
  const [projects, setProjects] = useState<ProjectSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [preset, setPreset] = useState<"pyticket" | "kanban" | "product">("pyticket");
  const [creating, setCreating] = useState(false);

  const canCreate = user?.role === "ADMIN" || user?.role === "MANAGER";

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/projects", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setProjects(d.projects || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  function handleNameChange(val: string) {
    setName(val);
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

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, key: key.toUpperCase(), description, color, preset }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Could not create project", "error");
        return;
      }
      toast(`Project ${data.project.name} created!`);
      setModalOpen(false);
      setName("");
      setKey("");
      setDescription("");
      loadProjects();
    } finally {
      setCreating(false);
    }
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
          <Button variant="contained" startIcon={<Plus size={15} />} onClick={() => setModalOpen(true)}>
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
                  <Tooltip title="Workflow & Settings" arrow>
                    <IconButton component={Link} href={`/projects/${p.key}/settings`} size="small">
                      <Settings size={16} />
                    </IconButton>
                  </Tooltip>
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
        title="Create Project"
        description="Pick a workflow preset now — you can customize columns and rules anytime."
        size="lg"
      >
        <Box component="form" onSubmit={handleCreate} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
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
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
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
          </Box>
          <Divider />
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
            <Button variant="outlined" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={creating} startIcon={creating ? <CircularProgress size={14} color="inherit" /> : null}>
              Create Project
            </Button>
          </Box>
        </Box>
      </Modal>
    </Box>
  );
}
