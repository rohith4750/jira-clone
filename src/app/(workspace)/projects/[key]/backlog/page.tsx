"use client";

import React, { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Box, Checkbox, Menu, MenuItem, TextField } from "@mui/material";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronDown,
  ChevronRight,
  Flag,
  GripVertical,
  Loader2,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import {
  useCompleteSprintMutation,
  useCreateSprintMutation,
  useDeleteSprintMutation,
  useGetProjectQuery,
  useGetSprintsQuery,
  useUpdateSprintMutation,
} from "@/frontend/api/services/projects-api";
import { useGetTicketsQuery, useRankTicketsMutation, useUpdateTicketMutation } from "@/frontend/api/services/tickets-api";
import { roleAtLeast } from "@/shared/roles";
import { useAppActions } from "@/frontend/store/hooks";
import { ProjectHeader } from "@/frontend/components/projects/ProjectHeader";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import { useMoveComment } from "@/frontend/hooks/useMoveComment";
import {
  Avatar,
  AvatarStack,
  BlockedBadge,
  PriorityIcon,
  StatusPill,
  StoryPointsBadge,
  TypeIcon,
} from "@/frontend/components/ui/Badges";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { Modal } from "@/frontend/components/ui/Modal";
import { PyDatePicker } from "@/frontend/components/ui/PyDatePicker";
import { TYPE_META } from "@/shared/constants";
import { cn, formatShortDate } from "@/shared/utils";
import type { SafeUser, SprintDTO, TicketCardDTO, WorkflowStatusDTO } from "@/shared/types";

// Stable fallback, so the memos below don't rerun while data loads
const NO_TICKETS: TicketCardDTO[] = [];

const UNASSIGNED = "unassigned";
const VISIBLE_PEOPLE = 5;
const TYPE_OPTIONS = (["STORY", "TASK", "BUG"] as const).map((type) => ({
  value: type as string,
  label: TYPE_META[type].label,
  color: TYPE_META[type].color,
}));

function assigneesOf(ticket: TicketCardDTO): SafeUser[] {
  if (ticket.assignees && ticket.assignees.length > 0) return ticket.assignees.map((a) => a.user);
  return ticket.assignee ? [ticket.assignee] : [];
}

function toggled(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function BacklogPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { toast, openTicket, openCreateTicket } = useAppActions();

  const live = useLivePolling();
  const { currentData: project, isFetching: projectFetching, error: projectError } = useGetProjectQuery(projectKey);
  const { currentData: sprints = [], isLoading: sprintsLoading } = useGetSprintsQuery(projectKey, live);
  const { currentData: tickets = NO_TICKETS, isLoading: ticketsLoading } = useGetTicketsQuery({ projectKey }, live);
  const loading = (projectFetching && !project) || sprintsLoading || ticketsLoading;
  const [createSprint] = useCreateSprintMutation();
  const [updateSprint] = useUpdateSprintMutation();
  const [deleteSprint] = useDeleteSprintMutation();
  const [completeSprint] = useCompleteSprintMutation();
  const [updateTicket] = useUpdateTicketMutation();
  const [rankTickets] = useRankTicketsMutation();
  const { getMovePatch, moveCommentDialog } = useMoveComment(project);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({ backlog: true });
  const [search, setSearch] = useState("");
  const [epicFilter, setEpicFilter] = useState<string>("");
  // Within one filter any choice matches; a ticket must pass every filter
  const [labelFilter, setLabelFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [assigneeFilter, setAssigneeFilter] = useState<string[]>([]);
  const [showAllPeople, setShowAllPeople] = useState(false);
  const filtered = Boolean(
    search.trim() || epicFilter || labelFilter.length || typeFilter.length || assigneeFilter.length
  );

  // Create or edit sprint modal
  const [sprintFormOpen, setSprintFormOpen] = useState(false);
  /** The sprint being edited, or null for a new one */
  const [editingSprint, setEditingSprint] = useState<SprintDTO | null>(null);
  const [sprintName, setSprintName] = useState("");
  const [sprintGoal, setSprintGoal] = useState("");
  const [sprintStart, setSprintStart] = useState("");
  const [sprintEnd, setSprintEnd] = useState("");

  // Complete Sprint modal
  const [completingSprint, setCompletingSprint] = useState<SprintDTO | null>(null);
  const [moveTo, setMoveTo] = useState<"BACKLOG" | "NEXT_SPRINT" | "NEW_SPRINT">("BACKLOG");
  const [targetSprintId, setTargetSprintId] = useState("");
  const [newSprintName, setNewSprintName] = useState("");

  const { run, submit, isBusy } = useBusy();
  const confirm = useConfirm();

  const canManage = roleAtLeast(project?.myRole, "MANAGER");
  const isAdmin = roleAtLeast(project?.myRole, "ADMIN");
  const canEdit = roleAtLeast(project?.myRole, "MEMBER");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  async function handleBacklogDragEnd(event: DragEndEvent) {
    if (!canEdit) return;
    const { active, over } = event;
    if (!over) return;
    const ticketId = String(active.id);
    const dropKey = String(over.id);
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket) return;

    const targetSprintId = dropKey === "drop-backlog" ? null : dropKey.replace(/^drop-sprint-/, "");
    if (dropKey !== "drop-backlog" && !dropKey.startsWith("drop-sprint-")) return;
    if (ticket.sprintId === targetSprintId) return;

    await moveTicketToSprint(ticket, targetSprintId);
  }

  const epics = useMemo(() => tickets.filter((t) => t.type === "EPIC"), [tickets]);

  // Everyone with work in this project
  const people = useMemo(() => {
    const byId = new Map(tickets.filter((t) => t.type !== "EPIC").flatMap(assigneesOf).map((u) => [u.id, u]));
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [tickets]);

  const workItems = useMemo(() => {
    return tickets.filter((t) => {
      if (t.type === "EPIC") return false;
      if (epicFilter && t.epicId !== epicFilter) return false;
      if (typeFilter.length > 0 && !typeFilter.includes(t.type)) return false;
      if (labelFilter.length > 0 && !t.labels.some((l) => labelFilter.includes(l.label.id))) return false;
      if (assigneeFilter.length > 0) {
        const ids = assigneesOf(t).map((u) => u.id);
        if (!(ids.length > 0 ? ids : [UNASSIGNED]).some((id) => assigneeFilter.includes(id))) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!t.key.toLowerCase().includes(q) && !t.title.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [tickets, epicFilter, typeFilter, labelFilter, assigneeFilter, search]);

  function clearFilters() {
    setSearch("");
    setEpicFilter("");
    setLabelFilter([]);
    setTypeFilter([]);
    setAssigneeFilter([]);
  }

  function openSprintForm(sprint: SprintDTO | null) {
    setEditingSprint(sprint);
    setSprintName(sprint?.name ?? "");
    setSprintGoal(sprint?.goal ?? "");
    setSprintStart(sprint?.startDate?.slice(0, 10) ?? "");
    setSprintEnd(sprint?.endDate?.slice(0, 10) ?? "");
    setSprintFormOpen(true);
  }

  async function handleSaveSprint(e: React.FormEvent) {
    e.preventDefault();
    if (!sprintName.trim()) return;
    const values = {
      name: sprintName.trim(),
      goal: sprintGoal,
      startDate: sprintStart || null,
      endDate: sprintEnd || null,
    };
    const { error } = editingSprint
      ? await updateSprint({ id: editingSprint.id, ...values })
      : await createSprint({ projectKey, ...values });
    if (error) return;
    toast(editingSprint ? "Sprint updated" : "Sprint created!");
    setSprintFormOpen(false);
  }

  async function handleDeleteSprint(sprint: SprintDTO) {
    const confirmed = await confirm({
      title: `Delete ${sprint.name}?`,
      description: "Its tickets are kept and go back to the backlog. The sprint and its burndown history can't be restored.",
      confirmLabel: "Delete sprint",
      tone: "danger",
    });
    if (!confirmed) return;
    const { error } = await deleteSprint(sprint.id);
    if (!error) toast(`Deleted ${sprint.name}`);
  }

  async function handleStartSprint(sprint: SprintDTO) {
    const { error } = await updateSprint({ id: sprint.id, status: "ACTIVE" });
    if (!error) toast(`Started ${sprint.name}!`);
  }

  async function handleCompleteSprint(e: React.FormEvent) {
    e.preventDefault();
    if (!completingSprint) return;
    const { data } = await completeSprint({
      id: completingSprint.id,
      moveTo,
      targetSprintId: moveTo === "NEXT_SPRINT" ? targetSprintId : undefined,
      newSprintName: moveTo === "NEW_SPRINT" ? newSprintName : undefined,
    });
    if (!data) return;
    toast(`Completed! ${data.completedCount} done, ${data.movedCount} moved to ${data.movedTo}.`);
    setCompletingSprint(null);
  }

  async function moveTicketToSprint(ticket: TicketCardDTO, sprintId: string | null) {
    // The row moves at once, and moves back if the save fails
    const { error } = await updateTicket({
      key: ticket.key,
      patch: { sprintId },
      optimistic: { projectKey, changes: { sprintId } },
    });
    if (!error) {
      toast(`Moved ${ticket.key} to ${sprintId ? sprints.find((s) => s.id === sprintId)?.name || "Sprint" : "Backlog"}`);
    }
  }

  async function changeStatus(ticket: TicketCardDTO, status: WorkflowStatusDTO) {
    if (status.id === ticket.statusId) return;
    const patch = await getMovePatch(ticket, status.id);
    if (!patch) return;
    // The row changes at once, and changes back if a workflow rule rejects it
    const { error } = await updateTicket({
      key: ticket.key,
      patch,
      optimistic: { projectKey, changes: { statusId: status.id, status } },
    });
    if (!error) toast(`Moved ${ticket.key} → ${status.name}`);
  }

  async function moveRank(list: TicketCardDTO[], index: number, delta: -1 | 1) {
    const item = list[index];
    const neighbour = list[index + delta];
    if (!item || !neighbour) return;
    // Rank the whole sprint or backlog, so tickets hidden by a filter keep their place
    const ids = tickets
      .filter((t) => t.type !== "EPIC" && t.sprintId === item.sprintId && t.id !== item.id)
      .map((t) => t.id);
    ids.splice(ids.indexOf(neighbour.id) + (delta === 1 ? 1 : 0), 0, item.id);

    await rankTickets({ projectKey, ids });
  }

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <MissingRecord what="Project" error={projectError} />;

  const backlogItems = workItems.filter((t) => t.sprintId === null);
  const activeSprint = sprints.find((s) => s.status === "ACTIVE");
  const plannedSprints = sprints.filter((s) => s.status === "PLANNED");

  return (
    <div className="flex flex-col min-h-full">
      <ProjectHeader
        projectKey={project.key}
        projectName={project.name}
        projectColor={project.color}
        description={project.description}
        actions={
          <div className="flex items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => openSprintForm(null)}
                className="btn-secondary py-1.5 text-xs"
              >
                <Plus size={14} /> Create Sprint
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => openCreateTicket({ projectId: project.id })}
                className="btn-primary py-1.5 text-xs"
              >
                <Plus size={14} /> Create Ticket
              </button>
            )}
          </div>
        }
      />

      <div className="mx-auto w-full max-w-7xl space-y-5 p-5 lg:p-6">
        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                className="input-field w-64 py-1.5 pl-9 text-xs"
                placeholder="Filter backlog & sprints…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by assignee">
              {people
                .filter((u, i) => showAllPeople || i < VISIBLE_PEOPLE || assigneeFilter.includes(u.id))
                .map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    aria-label={`Filter by ${u.name}`}
                    aria-pressed={assigneeFilter.includes(u.id)}
                    onClick={() => setAssigneeFilter((curr) => toggled(curr, u.id))}
                    className={cn("rounded-full transition", assigneeFilter.includes(u.id) && "ring-2 ring-brand-500")}
                  >
                    <Avatar name={u.name} color={u.avatarColor} size="sm" />
                  </button>
                ))}
              {people.length > VISIBLE_PEOPLE && (
                <button
                  type="button"
                  onClick={() => setShowAllPeople((v) => !v)}
                  className="badge cursor-pointer border-border bg-surface-muted text-ink-secondary"
                >
                  {showAllPeople ? "Less" : `+${people.length - VISIBLE_PEOPLE}`}
                </button>
              )}
              <button
                type="button"
                aria-pressed={assigneeFilter.includes(UNASSIGNED)}
                onClick={() => setAssigneeFilter((curr) => toggled(curr, UNASSIGNED))}
                className={cn(
                  "badge cursor-pointer transition",
                  assigneeFilter.includes(UNASSIGNED)
                    ? "border-brand-500 bg-brand-600 text-white"
                    : "border-border bg-surface-elevated text-ink-secondary hover:bg-surface-muted"
                )}
              >
                Unassigned
              </button>
            </div>

            <FilterSelect
              name="Label"
              options={project.labels.map((l) => ({ value: l.id, label: l.name, color: l.color }))}
              selected={labelFilter}
              onChange={setLabelFilter}
            />
            <FilterSelect name="Type" options={TYPE_OPTIONS} selected={typeFilter} onChange={setTypeFilter} />

            {filtered && (
              <button type="button" onClick={clearFilters} className="btn-ghost py-1 text-xs">
                Clear filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEpicFilter("")}
              className={cn(
                "badge cursor-pointer transition",
                !epicFilter ? "border-brand-500 bg-brand-600 text-white" : "border-border bg-surface-elevated text-ink-secondary hover:bg-surface-muted"
              )}
            >
              All Epics
            </button>
            {epics.map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => setEpicFilter(epicFilter === ep.id ? "" : ep.id)}
                className={cn(
                  "badge cursor-pointer transition",
                  epicFilter === ep.id
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-300"
                )}
              >
                <Zap size={10} /> {ep.key}: {ep.title.slice(0, 20)}
              </button>
            ))}
          </div>
        </div>

        {/* Sprints + Product Backlog (Drag & Drop) */}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleBacklogDragEnd}>
        {sprints.map((sprint) => {
          const items = workItems.filter((t) => t.sprintId === sprint.id);
          const isOpen = expanded[sprint.id] ?? sprint.status !== "COMPLETED";
          const totalPts = items.reduce((s, t) => s + (t.storyPoints ?? 0), 0);
          const donePts = items
            .filter((t) => t.status.category === "DONE")
            .reduce((s, t) => s + (t.storyPoints ?? 0), 0);

          return (
            <DroppableContainer key={sprint.id} id={`drop-sprint-${sprint.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-muted/40 px-4 py-3 border-b border-border">
                <button
                  type="button"
                  onClick={() => setExpanded((p) => ({ ...p, [sprint.id]: !isOpen }))}
                  className="flex items-center gap-2 text-left min-w-0"
                >
                  {isOpen ? <ChevronDown size={16} className="text-ink-muted" /> : <ChevronRight size={16} className="text-ink-muted" />}
                  <span className="text-sm font-bold text-ink">{sprint.name}</span>
                  <span
                    className={cn(
                      "badge text-[10px] uppercase",
                      sprint.status === "ACTIVE" && "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
                      sprint.status === "PLANNED" && "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
                      sprint.status === "COMPLETED" && "border-border bg-surface-muted text-ink-muted"
                    )}
                  >
                    {sprint.status}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {items.length} issue{items.length === 1 ? "" : "s"}
                  </span>
                  {sprint.startDate && (
                    <span className="hidden md:inline text-[11px] text-ink-muted">
                      · {formatShortDate(sprint.startDate)} → {formatShortDate(sprint.endDate)}
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-ink-muted">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{donePts}</span>
                    /{totalPts} pts
                  </span>
                  {canManage && sprint.status === "PLANNED" && (
                    <LoadingButton
                      loading={isBusy(`start-${sprint.id}`)}
                      icon={<Play size={12} />}
                      disabled={Boolean(activeSprint)}
                      title={activeSprint ? `Complete ${activeSprint.name} before starting another sprint` : undefined}
                      onClick={() => run(`start-${sprint.id}`, () => handleStartSprint(sprint))}
                      className="btn-primary py-1 px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Start Sprint
                    </LoadingButton>
                  )}
                  {canManage && sprint.status === "ACTIVE" && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompletingSprint(sprint);
                        setMoveTo(plannedSprints.length > 0 ? "NEXT_SPRINT" : "BACKLOG");
                        setTargetSprintId(plannedSprints[0]?.id || "");
                        setNewSprintName(`Sprint ${sprints.length + 1}`);
                      }}
                      className="btn-secondary py-1 px-2.5 text-xs"
                    >
                      <Flag size={12} /> Complete Sprint
                    </button>
                  )}
                  {isAdmin && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Edit ${sprint.name}`}
                        title="Edit sprint"
                        onClick={() => openSprintForm(sprint)}
                        className="rounded p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                      >
                        <Pencil size={14} />
                      </button>
                      <LoadingButton
                        loading={isBusy(`delete-${sprint.id}`)}
                        icon={<Trash2 size={14} />}
                        aria-label={`Delete ${sprint.name}`}
                        title="Delete sprint"
                        onClick={() => run(`delete-${sprint.id}`, () => handleDeleteSprint(sprint))}
                        className="rounded p-1.5 text-ink-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      />
                    </div>
                  )}
                </div>
              </div>

              {isOpen && (
                <div>
                  {sprint.goal && (
                    <p className="border-b border-border bg-surface-elevated px-4 py-2 text-xs text-ink-muted">
                      <span className="font-semibold text-ink-secondary">Goal:</span> {sprint.goal}
                    </p>
                  )}
                  <div className="divide-y divide-border">
                    {items.map((t, idx) => (
                      <BacklogRow
                        key={t.id}
                        ticket={t}
                        sprints={sprints}
                        canEdit={Boolean(canEdit)}
                        onOpen={() => openTicket(t.key)}
                        onMoveSprint={(sid) => moveTicketToSprint(t, sid)}
                        statuses={project.statuses}
                        onChangeStatus={(status) => changeStatus(t, status)}
                        onMoveUp={idx > 0 ? () => moveRank(items, idx, -1) : undefined}
                        onMoveDown={idx < items.length - 1 ? () => moveRank(items, idx, 1) : undefined}
                      />
                    ))}
                    {items.length === 0 && (
                      <p className="px-4 py-6 text-center text-xs text-ink-muted">
                        {filtered
                          ? "No tickets in this sprint match your filters."
                          : "No tickets in this sprint yet. Move items from the backlog or create a ticket."}
                      </p>
                    )}
                  </div>
                  {canEdit && sprint.status !== "COMPLETED" && (
                    <div className="border-t border-border bg-surface-muted/20 px-4 py-2">
                      <button
                        type="button"
                        onClick={() => openCreateTicket({ projectId: project.id, sprintId: sprint.id })}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
                      >
                        <Plus size={13} /> Add issue to {sprint.name}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </DroppableContainer>
          );
        })}

        {/* Product Backlog */}
        <DroppableContainer id="drop-backlog">
          <div className="flex items-center justify-between bg-surface-muted/40 px-4 py-3 border-b border-border">
            <button
              type="button"
              onClick={() => setExpanded((p) => ({ ...p, backlog: !p.backlog }))}
              className="flex items-center gap-2"
            >
              {expanded.backlog ? <ChevronDown size={16} className="text-ink-muted" /> : <ChevronRight size={16} className="text-ink-muted" />}
              <span className="text-sm font-bold text-ink">Product Backlog</span>
              <span className="text-xs text-ink-muted">{backlogItems.length} issues</span>
            </button>
            <span className="font-mono text-xs text-ink-muted">
              {backlogItems.reduce((s, t) => s + (t.storyPoints ?? 0), 0)} pts
            </span>
          </div>

          {expanded.backlog && (
            <div className="divide-y divide-border">
              {backlogItems.map((t, idx) => (
                <BacklogRow
                  key={t.id}
                  ticket={t}
                  sprints={sprints}
                  canEdit={Boolean(canEdit)}
                  onOpen={() => openTicket(t.key)}
                  onMoveSprint={(sid) => moveTicketToSprint(t, sid)}
                  statuses={project.statuses}
                  onChangeStatus={(status) => changeStatus(t, status)}
                  onMoveUp={idx > 0 ? () => moveRank(backlogItems, idx, -1) : undefined}
                  onMoveDown={idx < backlogItems.length - 1 ? () => moveRank(backlogItems, idx, 1) : undefined}
                />
              ))}
              {backlogItems.length === 0 && (
                <p className="px-4 py-6 text-center text-xs text-ink-muted">
                  {filtered ? "No backlog tickets match your filters." : "Backlog is empty — great planning!"}
                </p>
              )}
            </div>
          )}
        </DroppableContainer>
        </DndContext>
      </div>

      {moveCommentDialog}

      {/* Create or edit sprint */}
      <Modal
        open={sprintFormOpen}
        onClose={() => setSprintFormOpen(false)}
        title={editingSprint ? "Edit Sprint" : "Create Sprint"}
        description="Define a focused iteration goal and timeframe."
      >
        <form onSubmit={submit("save-sprint", handleSaveSprint)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Sprint Name *</label>
            <input
              required
              className="input-field"
              placeholder={`Sprint ${sprints.length + 1}`}
              value={sprintName}
              onChange={(e) => setSprintName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-secondary">Sprint Goal</label>
            <textarea
              rows={2}
              className="input-field"
              placeholder="What outcome will the team ship?"
              value={sprintGoal}
              onChange={(e) => setSprintGoal(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <PyDatePicker label="Start Date" value={sprintStart} onChange={setSprintStart} />
            <PyDatePicker label="End Date" value={sprintEnd} onChange={setSprintEnd} />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" onClick={() => setSprintFormOpen(false)} className="btn-secondary">Cancel</button>
            <LoadingButton type="submit" loading={isBusy("save-sprint")} className="btn-primary">{editingSprint ? "Save Changes" : "Create Sprint"}</LoadingButton>
          </div>
        </form>
      </Modal>

      {/* Complete Sprint Rollover Modal */}
      <Modal
        open={Boolean(completingSprint)}
        onClose={() => setCompletingSprint(null)}
        title={`Complete ${completingSprint?.name || ""}`}
        description="Choose where unfinished tickets should automatically move."
      >
        <form onSubmit={submit("complete-sprint", handleCompleteSprint)} className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs text-ink-secondary">
            Unfinished tickets:{" "}
            <strong className="text-ink">
              {completingSprint
                ? tickets.filter(
                    (t) => t.sprintId === completingSprint.id && t.status.category !== "DONE"
                  ).length
                : 0}
            </strong>
          </div>

          <div className="space-y-2 text-xs">
            <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 cursor-pointer hover:bg-surface-muted/40">
              <input
                type="radio"
                checked={moveTo === "BACKLOG"}
                onChange={() => setMoveTo("BACKLOG")}
                className="mt-0.5"
              />
              <div>
                <p className="font-semibold text-ink">Move to Product Backlog</p>
                <p className="text-ink-muted">Return incomplete tickets to the backlog for re-prioritization.</p>
              </div>
            </label>

            {plannedSprints.length > 0 && (
              <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 cursor-pointer hover:bg-surface-muted/40">
                <input
                  type="radio"
                  checked={moveTo === "NEXT_SPRINT"}
                  onChange={() => setMoveTo("NEXT_SPRINT")}
                  className="mt-0.5"
                />
                <div className="flex-1 space-y-2">
                  <p className="font-semibold text-ink">Move to an existing planned sprint</p>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={targetSprintId}
                    onChange={(e) => setTargetSprintId(e.target.value)}
                    disabled={moveTo !== "NEXT_SPRINT"}
                  >
                    {plannedSprints.map((s) => (
                      <MenuItem key={s.id} value={s.id}>
                        {s.name}
                      </MenuItem>
                    ))}
                  </TextField>
                </div>
              </label>
            )}

            <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 cursor-pointer hover:bg-surface-muted/40">
              <input
                type="radio"
                checked={moveTo === "NEW_SPRINT"}
                onChange={() => setMoveTo("NEW_SPRINT")}
                className="mt-0.5"
              />
              <div className="flex-1 space-y-2">
                <p className="font-semibold text-ink">Create a new sprint automatically</p>
                <input
                  className="input-field py-1.5 text-xs"
                  placeholder="New sprint name"
                  value={newSprintName}
                  onChange={(e) => setNewSprintName(e.target.value)}
                  disabled={moveTo !== "NEW_SPRINT"}
                />
              </div>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" onClick={() => setCompletingSprint(null)} className="btn-secondary">Cancel</button>
            <LoadingButton type="submit" loading={isBusy("complete-sprint")} className="btn-primary">Complete Sprint</LoadingButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function FilterSelect({
  name,
  options,
  selected,
  onChange,
}: {
  name: string;
  options: Array<{ value: string; label: string; color: string }>;
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  return (
    <TextField
      select
      size="small"
      value={selected}
      onChange={(e) => onChange(e.target.value as unknown as string[])}
      slotProps={{
        select: {
          multiple: true,
          displayEmpty: true,
          renderValue: () => (selected.length > 0 ? `${name} (${selected.length})` : name),
          SelectDisplayProps: { "aria-label": `Filter by ${name.toLowerCase()}` },
        },
      }}
      sx={{ minWidth: 110, "& .MuiOutlinedInput-root": { fontSize: "0.78rem", height: 32 } }}
    >
      {options.length === 0 && <MenuItem disabled>No {name.toLowerCase()}s in this project</MenuItem>}
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value} dense>
          <Checkbox size="small" checked={selected.includes(o.value)} sx={{ p: 0.5 }} />
          <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: o.color, flexShrink: 0 }} />
          <span>{o.label}</span>
        </MenuItem>
      ))}
    </TextField>
  );
}

function StatusMenu({
  ticket,
  statuses,
  onChange,
}: {
  ticket: TicketCardDTO;
  statuses: WorkflowStatusDTO[];
  onChange: (status: WorkflowStatusDTO) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-label={`Change status of ${ticket.key}, now ${ticket.status.name}`}
        onClick={(e) => setAnchor(e.currentTarget)}
        className="inline-flex shrink-0 items-center gap-0.5 rounded-full text-ink-muted hover:text-ink"
      >
        <StatusPill name={ticket.status.name} color={ticket.status.color} />
        <ChevronDown size={12} />
      </button>
      <Menu open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)}>
        {statuses.map((s) => (
          <MenuItem
            key={s.id}
            dense
            selected={s.id === ticket.statusId}
            onClick={() => {
              setAnchor(null);
              onChange(s);
            }}
            sx={{ gap: 1 }}
          >
            <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: s.color, flexShrink: 0 }} />
            {s.name}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function DroppableContainer({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        "card overflow-hidden transition-colors",
        isOver && "border-[#1a6fbe] ring-2 ring-[#1a6fbe]/25 bg-[#eaf3fb]/25 dark:bg-[#0a3a66]/20"
      )}
    >
      {children}
    </section>
  );
}

function BacklogRow({
  ticket,
  sprints,
  canEdit,
  onOpen,
  onMoveSprint,
  statuses,
  onChangeStatus,
  onMoveUp,
  onMoveDown,
}: {
  ticket: TicketCardDTO;
  sprints: SprintDTO[];
  canEdit: boolean;
  onOpen: () => void;
  onMoveSprint: (sprintId: string | null) => void;
  statuses: WorkflowStatusDTO[];
  onChangeStatus: (status: WorkflowStatusDTO) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: ticket.id,
    disabled: !canEdit,
  });

  const dragStyle: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.45 : 1,
    zIndex: isDragging ? 40 : undefined,
    position: isDragging ? "relative" : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={dragStyle}
      className={cn(
        "group flex flex-wrap items-center gap-2.5 bg-surface-elevated px-3 py-2 text-xs transition hover:bg-surface-muted/45 sm:flex-nowrap",
        isDragging && "shadow-popover rounded-[6px] ring-1 ring-[#1a6fbe]"
      )}
    >
      {canEdit && (
        <div className="flex flex-col text-ink-muted/60">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={!onMoveUp}
            className="leading-none hover:text-ink disabled:opacity-20"
            title="Rank up"
          >
            ▲
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={!onMoveDown}
            className="leading-none hover:text-ink disabled:opacity-20"
            title="Rank down"
          >
            ▼
          </button>
        </div>
      )}
      <button
        type="button"
        {...listeners}
        {...attributes}
        className={cn(
          "hidden sm:flex items-center text-ink-muted/50 hover:text-ink shrink-0",
          canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-default"
        )}
        title={canEdit ? "Drag to move between sprints and backlog" : undefined}
      >
        <GripVertical size={14} />
      </button>
      <TypeIcon type={ticket.type} />
      <button
        type="button"
        onClick={onOpen}
        className="font-mono text-[11px] font-semibold text-ink-muted hover:text-brand-600 shrink-0"
      >
        {ticket.key}
      </button>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "flex-1 truncate text-left text-[13px] font-medium hover:text-brand-600 dark:hover:text-brand-400",
          ticket.status.category === "DONE" ? "line-through text-ink-muted" : "text-ink"
        )}
      >
        {ticket.title}
      </button>

      {ticket.isBlocked && <BlockedBadge blockers={ticket.blockers} compact />}

      {ticket.epic && (
        <span className="hidden lg:inline-flex items-center rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
          {ticket.epic.key}
        </span>
      )}

      <PriorityIcon priority={ticket.priority} />
      <StoryPointsBadge points={ticket.storyPoints} />
      {canEdit ? (
        <StatusMenu ticket={ticket} statuses={statuses} onChange={onChangeStatus} />
      ) : (
        <StatusPill name={ticket.status.name} color={ticket.status.color} />
      )}

      {canEdit && (
        <TextField
          select
          size="small"
          value={ticket.sprintId || ""}
          onChange={(e) => onMoveSprint(e.target.value || null)}
          slotProps={{ select: { displayEmpty: true } }}
          sx={{
            display: { xs: "none", md: "inline-flex" },
            minWidth: 150,
            "& .MuiOutlinedInput-root": { fontSize: "0.72rem", height: 30 },
          }}
        >
          <MenuItem value="">Backlog</MenuItem>
          {sprints
            .filter((s) => s.status !== "COMPLETED")
            .map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name}
              </MenuItem>
            ))}
        </TextField>
      )}

      <AvatarStack
        users={
          ticket.assignees && ticket.assignees.length > 0
            ? ticket.assignees.map((a) => a.user)
            : ticket.assignee
            ? [ticket.assignee]
            : []
        }
        size="sm"
        max={3}
      />
    </div>
  );
}
