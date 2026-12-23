"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { MenuItem, TextField } from "@mui/material";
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
  Play,
  Plus,
  Search,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ProjectHeader } from "@/components/projects/ProjectHeader";
import {
  AvatarStack,
  BlockedBadge,
  PriorityIcon,
  StatusPill,
  StoryPointsBadge,
  TypeIcon,
} from "@/components/ui/Badges";
import { Modal } from "@/components/ui/Modal";
import { PyDatePicker } from "@/components/ui/PyDatePicker";
import { cn, formatShortDate } from "@/lib/utils";
import type { SprintDTO, TicketCardDTO } from "@/types";

interface ProjectInfo {
  id: string;
  key: string;
  name: string;
  color: string;
  description: string;
}

export default function BacklogPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { user, toast, openTicket, openCreateTicket, ticketRefreshToken } = useApp();

  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [sprints, setSprints] = useState<SprintDTO[]>([]);
  const [tickets, setTickets] = useState<TicketCardDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({ backlog: true });
  const [search, setSearch] = useState("");
  const [epicFilter, setEpicFilter] = useState<string>("");

  // Create Sprint modal
  const [createSprintOpen, setCreateSprintOpen] = useState(false);
  const [sprintName, setSprintName] = useState("");
  const [sprintGoal, setSprintGoal] = useState("");
  const [sprintStart, setSprintStart] = useState("");
  const [sprintEnd, setSprintEnd] = useState("");

  // Complete Sprint modal
  const [completingSprint, setCompletingSprint] = useState<SprintDTO | null>(null);
  const [moveTo, setMoveTo] = useState<"BACKLOG" | "NEXT_SPRINT" | "NEW_SPRINT">("BACKLOG");
  const [targetSprintId, setTargetSprintId] = useState("");
  const [newSprintName, setNewSprintName] = useState("");

  const canManage = user?.role === "ADMIN" || user?.role === "MANAGER";
  const canEdit = user && user.role !== "VIEWER";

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

  const loadData = useCallback(async () => {
    try {
      const [pRes, sRes, tRes] = await Promise.all([
        fetch(`/api/projects/${projectKey}`, { cache: "no-store" }),
        fetch(`/api/projects/${projectKey}/sprints`, { cache: "no-store" }),
        fetch(`/api/tickets?projectKey=${projectKey}`, { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pd = await pRes.json();
        setProject(pd.project);
      }
      if (sRes.ok) {
        const sd = await sRes.json();
        const list: SprintDTO[] = sd.sprints || [];
        setSprints(list);
        setExpanded((prev) => {
          const next = { ...prev };
          for (const sp of list) {
            if (next[sp.id] === undefined && sp.status !== "COMPLETED") {
              next[sp.id] = true;
            }
          }
          return next;
        });
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTickets(td.tickets || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    loadData();
  }, [loadData, ticketRefreshToken]);

  const epics = useMemo(() => tickets.filter((t) => t.type === "EPIC"), [tickets]);

  const workItems = useMemo(() => {
    return tickets.filter((t) => {
      if (t.type === "EPIC") return false;
      if (epicFilter && t.epicId !== epicFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!t.key.toLowerCase().includes(q) && !t.title.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [tickets, epicFilter, search]);

  async function handleCreateSprint(e: React.FormEvent) {
    e.preventDefault();
    if (!sprintName.trim()) return;
    const res = await fetch(`/api/projects/${projectKey}/sprints`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: sprintName,
        goal: sprintGoal,
        startDate: sprintStart || null,
        endDate: sprintEnd || null,
      }),
    });
    if (res.ok) {
      toast("Sprint created!");
      setCreateSprintOpen(false);
      setSprintName("");
      setSprintGoal("");
      setSprintStart("");
      setSprintEnd("");
      loadData();
    } else {
      const d = await res.json();
      toast(d.error || "Failed to create sprint", "error");
    }
  }

  async function handleStartSprint(sprint: SprintDTO) {
    const res = await fetch(`/api/sprints/${sprint.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "ACTIVE" }),
    });
    if (res.ok) {
      toast(`Started ${sprint.name}!`);
      loadData();
    } else {
      const d = await res.json();
      toast(d.error || "Could not start sprint", "error");
    }
  }

  async function handleCompleteSprint(e: React.FormEvent) {
    e.preventDefault();
    if (!completingSprint) return;
    const res = await fetch(`/api/sprints/${completingSprint.id}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        moveTo,
        targetSprintId: moveTo === "NEXT_SPRINT" ? targetSprintId : undefined,
        newSprintName: moveTo === "NEW_SPRINT" ? newSprintName : undefined,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      toast(`Completed! ${d.completedCount} done, ${d.movedCount} moved to ${d.movedTo}.`);
      setCompletingSprint(null);
      loadData();
    } else {
      toast(d.error || "Could not complete sprint", "error");
    }
  }

  async function moveTicketToSprint(ticket: TicketCardDTO, sprintId: string | null) {
    const res = await fetch(`/api/tickets/${ticket.key}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sprintId }),
    });
    if (res.ok) {
      toast(`Moved ${ticket.key} to ${sprintId ? sprints.find((s) => s.id === sprintId)?.name || "Sprint" : "Backlog"}`);
      loadData();
    }
  }

  async function moveRank(list: TicketCardDTO[], index: number, delta: -1 | 1) {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const copy = [...list];
    const [item] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, item);

    await fetch("/api/tickets/bulk-rank", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        updates: copy.map((t, idx) => ({ id: t.id, rank: idx + 1 })),
      }),
    });
    loadData();
  }

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <div className="p-10 text-center text-sm text-ink-muted">Project not found.</div>;

  const backlogItems = workItems.filter((t) => t.sprintId === null);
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
                onClick={() => setCreateSprintOpen(true)}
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
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              className="input-field w-64 py-1.5 pl-9 text-xs"
              placeholder="Filter backlog & sprints…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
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
          const isOpen = Boolean(expanded[sprint.id]);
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
                    <button
                      type="button"
                      onClick={() => handleStartSprint(sprint)}
                      className="btn-primary py-1 px-2.5 text-xs"
                    >
                      <Play size={12} /> Start Sprint
                    </button>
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
                        onMoveUp={idx > 0 ? () => moveRank(items, idx, -1) : undefined}
                        onMoveDown={idx < items.length - 1 ? () => moveRank(items, idx, 1) : undefined}
                      />
                    ))}
                    {items.length === 0 && (
                      <p className="px-4 py-6 text-center text-xs text-ink-muted">
                        No tickets in this sprint yet. Move items from the backlog or create a ticket.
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
                  onMoveUp={idx > 0 ? () => moveRank(backlogItems, idx, -1) : undefined}
                  onMoveDown={idx < backlogItems.length - 1 ? () => moveRank(backlogItems, idx, 1) : undefined}
                />
              ))}
              {backlogItems.length === 0 && (
                <p className="px-4 py-6 text-center text-xs text-ink-muted">
                  Backlog is empty — great planning!
                </p>
              )}
            </div>
          )}
        </DroppableContainer>
        </DndContext>
      </div>

      {/* Create Sprint Modal */}
      <Modal
        open={createSprintOpen}
        onClose={() => setCreateSprintOpen(false)}
        title="Create Sprint"
        description="Define a focused iteration goal and timeframe."
      >
        <form onSubmit={handleCreateSprint} className="space-y-4">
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
            <button type="button" onClick={() => setCreateSprintOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Sprint</button>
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
        <form onSubmit={handleCompleteSprint} className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs text-ink-secondary">
            Unfinished tickets:{" "}
            <strong className="text-ink">
              {completingSprint
                ? workItems.filter(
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
            <button type="submit" className="btn-primary">Complete Sprint</button>
          </div>
        </form>
      </Modal>
    </div>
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
  onMoveUp,
  onMoveDown,
}: {
  ticket: TicketCardDTO;
  sprints: SprintDTO[];
  canEdit: boolean;
  onOpen: () => void;
  onMoveSprint: (sprintId: string | null) => void;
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
      <StatusPill name={ticket.status.name} color={ticket.status.color} />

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
