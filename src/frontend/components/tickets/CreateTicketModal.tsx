"use client";

import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Divider,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { Modal } from "@/frontend/components/ui/Modal";
import { PyDatePicker } from "@/frontend/components/ui/PyDatePicker";
import { PriorityIcon, TypeIcon } from "@/frontend/components/ui/Badges";
import { MultiAssigneeSelect } from "@/frontend/components/tickets/MultiAssigneeSelect";
import { LabelSelect } from "@/frontend/components/tickets/LabelSelect";
import { CustomFieldInput } from "@/frontend/components/tickets/CustomFieldInput";
import { skipToken } from "@reduxjs/toolkit/query";
import { useGetProjectQuery, useGetReleasesQuery, useGetSprintsQuery } from "@/frontend/api/services/projects-api";
import { useCreateTicketMutation, useGetTicketsQuery } from "@/frontend/api/services/tickets-api";
import { useProjectPeople } from "@/frontend/hooks/useProjectPeople";
import { useAppActions, useAppSelector } from "@/frontend/store/hooks";
import { useBusy } from "@/frontend/hooks/useBusy";
import { STORY_POINT_OPTIONS } from "@/shared/constants";
import { parseDuration } from "@/frontend/lib/duration";
import { roleAtLeast } from "@/shared/roles";
import type { ProjectSummaryDTO } from "@/shared/types";
import type { TicketPriority, TicketType } from "@prisma/client";

export function CreateTicketModal({ projects: allProjects }: { projects: ProjectSummaryDTO[] }) {
  const projects = allProjects.filter((p) => roleAtLeast(p.myRole, "MEMBER"));
  const createModalDefaults = useAppSelector((s) => s.ui.createTicket);
  const createModalOpen = createModalDefaults !== null;
  const { closeCreateTicket, toast } = useAppActions();
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<TicketType>("STORY");
  const [priority, setPriority] = useState<TicketPriority>("MEDIUM");
  const [statusId, setStatusId] = useState("");
  const [sprintId, setSprintId] = useState("");
  const [epicId, setEpicId] = useState("");
  const [releaseId, setReleaseId] = useState("");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [storyPoints, setStoryPoints] = useState<string>("");
  const [dueDate, setDueDate] = useState("");
  const [estimate, setEstimate] = useState("");
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const estimateMins = estimate.trim() ? parseDuration(estimate) : null;
  const estimateInvalid = Boolean(estimate.trim()) && estimateMins === null;
  const { submit, isBusy } = useBusy();
  const submitting = isBusy("create");

  // An epic spans sprints and can't sit inside another epic
  const isEpic = type === "EPIC";

  const selectedProject = projects.find((p) => p.id === projectId) || projects[0];
  const projectKey = selectedProject?.key ?? skipToken;

  const { currentData: project, isFetching: projectFetching } = useGetProjectQuery(
    createModalOpen ? projectKey : skipToken
  );
  const { people: users, isLoading: usersLoading } = useProjectPeople(project);
  const { currentData: sprints = [] } = useGetSprintsQuery(projectKey);
  const { currentData: releases = [] } = useGetReleasesQuery(projectKey);
  const { currentData: epics = [] } = useGetTicketsQuery(
    selectedProject ? { projectKey: selectedProject.key, type: "EPIC" } : skipToken
  );
  const [createTicket] = useCreateTicketMutation();

  useEffect(() => {
    if (!createModalDefaults) return;
    setProjectId(createModalDefaults.projectId || "");
    setType((createModalDefaults.type as TicketType) || "STORY");
    setStatusId(createModalDefaults.statusId || "");
    setSprintId(createModalDefaults.sprintId || "");
    setEpicId(createModalDefaults.epicId || "");
    setTitle("");
    setDescription("");
    setPriority("MEDIUM");
    setAssigneeIds([]);
    setLabelIds([]);
    setReleaseId("");
    setStoryPoints("");
    setDueDate("");
    setEstimate("");
    setCustomValues({});
  }, [createModalDefaults]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProject || !title.trim() || estimateInvalid) return;
    const { data: ticket } = await createTicket({
      projectId: selectedProject.id,
      title: title.trim(),
      description,
      type,
      priority,
      statusId: statusId || selectedProject.statuses[0]?.id,
      sprintId: isEpic ? null : sprintId || null,
      epicId: isEpic ? null : epicId || null,
      releaseId: releaseId || null,
      assigneeIds,
      labelIds,
      storyPoints: storyPoints ? Number(storyPoints) : null,
      dueDate: dueDate || null,
      originalEstimateMins: estimateMins,
      customFields: customValues,
    });
    if (!ticket) return;
    toast(`Created ${ticket.key}`);
    closeCreateTicket();
  }

  return (
    <Modal
      open={createModalOpen}
      onClose={closeCreateTicket}
      title="Create Ticket"
      description="Add an Epic, Story, Task, or Bug. Subtasks are added from inside a ticket."
      size="lg"
    >
      <Box component="form" onSubmit={submit("create", handleSubmit)} sx={{ display: "flex", flexDirection: "column", gap: 2.25 }}>
        {/* Project & Issue Type */}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
          <TextField
            select
            label="Project"
            required
            fullWidth
            size="small"
            value={selectedProject?.id || ""}
            onChange={(e) => {
              setProjectId(e.target.value);
              setAssigneeIds([]);
              setStatusId("");
              setSprintId("");
              setEpicId("");
              setReleaseId("");
              setLabelIds([]);
              setCustomValues({});
            }}
          >
            {projects.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                <Box
                  component="span"
                  sx={{
                    width: 10,
                    height: 10,
                    borderRadius: "3px",
                    bgcolor: p.color,
                    flexShrink: 0,
                  }}
                />
                <span>{p.name}</span>
                <Typography component="span" sx={{ ml: "auto", fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "text.secondary" }}>
                  {p.key}
                </Typography>
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            label="Issue Type"
            required
            fullWidth
            size="small"
            value={type}
            onChange={(e) => setType(e.target.value as TicketType)}
          >
            {(["STORY", "TASK", "BUG", "EPIC"] as TicketType[]).map((t) => (
              <MenuItem key={t} value={t}>
                <TypeIcon type={t} size={15} />
                <span>{t.charAt(0) + t.slice(1).toLowerCase()}</span>
              </MenuItem>
            ))}
          </TextField>
        </Box>

        {/* Summary */}
        <TextField
          label="Summary"
          required
          autoFocus
          fullWidth
          size="small"
          placeholder="e.g., Add SSO callback error banner on login screen"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        {/* Description */}
        <TextField
          label="Description"
          multiline
          rows={3}
          fullWidth
          size="small"
          placeholder="Context, acceptance criteria, reproduction steps…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {/* Metadata Grid */}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr 1fr" }, gap: 2 }}>
          <TextField
            select
            label="Status"
            fullWidth
            size="small"
            value={statusId || selectedProject?.statuses[0]?.id || ""}
            onChange={(e) => setStatusId(e.target.value)}
          >
            {(selectedProject?.statuses || []).map((s) => (
              <MenuItem key={s.id} value={s.id}>
                <Box
                  component="span"
                  sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: s.color, flexShrink: 0 }}
                />
                <span>{s.name}</span>
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            label="Priority"
            fullWidth
            size="small"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TicketPriority)}
          >
            {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as TicketPriority[]).map((p) => (
              <MenuItem key={p} value={p}>
                <PriorityIcon priority={p} size={14} />
                <span>{p.charAt(0) + p.slice(1).toLowerCase()}</span>
              </MenuItem>
            ))}
          </TextField>

          <MultiAssigneeSelect
            users={users}
            value={assigneeIds}
            onChange={setAssigneeIds}
            label="Assignees"
            loading={usersLoading}
          />

          <LabelSelect
            labels={project?.labels ?? []}
            value={labelIds}
            onChange={setLabelIds}
            loading={projectFetching && !project}
          />

          {!isEpic && (
            <TextField
              select
              label="Sprint"
              fullWidth
              size="small"
              value={sprintId}
              onChange={(e) => setSprintId(e.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                select: { displayEmpty: true, notched: true },
              }}
            >
              <MenuItem value="">Backlog</MenuItem>
              {sprints
                .filter((s) => s.status !== "COMPLETED")
                .map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    <span>{s.name}</span>
                    <Typography component="span" sx={{ ml: "auto", fontSize: "0.66rem", color: "text.secondary" }}>
                      {s.status}
                    </Typography>
                  </MenuItem>
                ))}
            </TextField>
          )}

          {!isEpic && (
            <TextField
              select
              label="Epic"
              fullWidth
              size="small"
              value={epicId}
              onChange={(e) => setEpicId(e.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                select: { displayEmpty: true, notched: true },
              }}
            >
              <MenuItem value="">
                <span className="text-ink-muted">No Epic</span>
              </MenuItem>
              {epics.map((ep) => (
                <MenuItem key={ep.id} value={ep.id}>
                  <Typography component="span" sx={{ fontFamily: "var(--font-mono)", fontSize: "0.72rem", color: "text.secondary" }}>
                    {ep.key}
                  </Typography>
                  <span className="truncate">{ep.title}</span>
                </MenuItem>
              ))}
            </TextField>
          )}

          <TextField
            select
            label="Release"
            fullWidth
            size="small"
            value={releaseId}
            onChange={(e) => setReleaseId(e.target.value)}
            slotProps={{
              inputLabel: { shrink: true },
              select: { displayEmpty: true, notched: true },
            }}
          >
            <MenuItem value="">
              <span className="text-ink-muted">None</span>
            </MenuItem>
            {releases.map((r) => (
              <MenuItem key={r.id} value={r.id}>
                <span className="font-mono">{r.name}</span>
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            label="Story Points"
            fullWidth
            size="small"
            value={storyPoints}
            onChange={(e) => setStoryPoints(e.target.value)}
            slotProps={{
              inputLabel: { shrink: true },
              select: { displayEmpty: true, notched: true },
            }}
          >
            <MenuItem value="">
              <span className="text-ink-muted">Unestimated</span>
            </MenuItem>
            {STORY_POINT_OPTIONS.map((p) => (
              <MenuItem key={p} value={String(p)}>
                <span className="font-mono">{p}</span>
                <span>pt{p === 1 ? "" : "s"}</span>
              </MenuItem>
            ))}
          </TextField>

          <PyDatePicker
            label="Due Date"
            value={dueDate}
            onChange={setDueDate}
          />

          <TextField
            label="Original Estimate"
            fullWidth
            size="small"
            placeholder="e.g. 4h or 1h 30m"
            value={estimate}
            onChange={(e) => setEstimate(e.target.value)}
            error={estimateInvalid}
            helperText={estimateInvalid ? "Use a time such as 4h, 1h 30m or 45m" : undefined}
            slotProps={{ inputLabel: { shrink: true } }}
          />

          {(project?.customFields ?? []).map((field) => (
            <CustomFieldInput
              key={field.id}
              field={field}
              label={field.name}
              value={customValues[field.id] ?? ""}
              onChange={(value) => setCustomValues((current) => ({ ...current, [field.id]: value }))}
            />
          ))}
        </Box>

        <Divider sx={{ mt: 0.5 }} />

        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1.25 }}>
          <Button variant="outlined" onClick={closeCreateTicket}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={submitting || !title.trim() || estimateInvalid}
            startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : null}
          >
            {submitting ? "Creating…" : "Create Ticket"}
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}
