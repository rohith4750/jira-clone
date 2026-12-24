"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MenuItem, TextField } from "@mui/material";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertOctagon,
  Calendar,
  GitPullRequest,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { useGetProjectQuery, useReorderStatusesMutation } from "@/frontend/api/services/projects-api";
import { useCreateTicketMutation, useGetTicketsQuery, useUpdateTicketMutation } from "@/frontend/api/services/tickets-api";
import { useProjectPeople } from "@/frontend/hooks/useProjectPeople";
import { roleAtLeast } from "@/shared/roles";
import { useAppActions, useCurrentUser } from "@/frontend/store/hooks";
import { AddColumnButton, ColumnMenu } from "@/frontend/components/projects/ColumnMenu";
import { ProjectHeader } from "@/frontend/components/projects/ProjectHeader";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { MultiAssigneeSelect } from "@/frontend/components/tickets/MultiAssigneeSelect";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import { useMoveComment } from "@/frontend/hooks/useMoveComment";
import {
  Avatar,
  AvatarStack,
  BlockedBadge,
  PriorityIcon,
  SlaBadge,
  StoryPointsBadge,
  TypeIcon,
} from "@/frontend/components/ui/Badges";
import { cn, formatCompactDate, isDueOverdue, plural } from "@/shared/utils";
import type { SafeUser, TicketCardDTO, WorkflowStatusDTO } from "@/shared/types";

// Stable fallbacks, so the memos below don't rerun while data loads
const NO_TICKETS: TicketCardDTO[] = [];

export default function BoardPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { user } = useCurrentUser();
  const { toast, openTicket, openCreateTicket } = useAppActions();

  const live = useLivePolling();
  const { currentData: project, isFetching: projectFetching, error: projectError } = useGetProjectQuery(projectKey, live);
  const { currentData: tickets = NO_TICKETS, isLoading: ticketsLoading } = useGetTicketsQuery({ projectKey }, live);
  const { people: users } = useProjectPeople(project);
  const [updateTicket] = useUpdateTicketMutation();
  const [createTicket] = useCreateTicketMutation();
  const [reorderStatuses] = useReorderStatusesMutation();
  const { getMovePatch, moveCommentDialog } = useMoveComment(project);
  const loading = (projectFetching && !project) || ticketsLoading;

  // Filters
  const [sprintFilter, setSprintFilter] = useState<string>("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [mineOnly, setMineOnly] = useState(false);
  const [blockedOnly, setBlockedOnly] = useState(false);
  const [bugsOnly, setBugsOnly] = useState(false);
  const [recentOnly, setRecentOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState<string>("");

  // Active drag state
  const [activeTicket, setActiveTicket] = useState<TicketCardDTO | null>(null);
  const [activeColumn, setActiveColumn] = useState<WorkflowStatusDTO | null>(null);

  // Inline quick create per column
  const [quickColId, setQuickColId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickAssigneeIds, setQuickAssigneeIds] = useState<string[]>([]);
  const { submit, isBusy } = useBusy();

  const canDrag = roleAtLeast(project?.myRole, "MEMBER");
  const canManage = roleAtLeast(project?.myRole, "MANAGER");

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const activeSprint = project?.sprints.find((s) => s.status === "ACTIVE") || null;
  // Backlog work stays off the board until a sprint starts. A project that has
  // no sprints at all is plain kanban, so its board shows everything.
  const awaitingSprint = sprintFilter === "active" && !activeSprint && (project?.sprints.length ?? 0) > 0;

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (t.type === "EPIC") return false;
      if (sprintFilter === "active") {
        if (awaitingSprint) return false;
        if (activeSprint && t.sprintId !== activeSprint.id) return false;
      } else if (sprintFilter === "backlog") {
        if (t.sprintId !== null) return false;
      } else if (sprintFilter !== "all") {
        if (t.sprintId !== sprintFilter) return false;
      }

      if (mineOnly) {
        const assigned = t.assignees?.some((a) => a.user.id === user?.id) || t.assigneeId === user?.id;
        if (!assigned) return false;
      }
      if (blockedOnly && !t.isBlocked) return false;
      if (bugsOnly && t.type !== "BUG") return false;
      if (recentOnly) {
        const diffHrs = (Date.now() - new Date(t.updatedAt).getTime()) / (1000 * 60 * 60);
        if (diffHrs > 24) return false;
      }
      if (overdueOnly && !isDueOverdue(t.dueDate, t.status.category === "DONE")) return false;
      if (assigneeFilter) {
        const assigned = t.assignees?.some((a) => a.user.id === assigneeFilter) || t.assigneeId === assigneeFilter;
        if (!assigned) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !t.key.toLowerCase().includes(q) &&
          !t.title.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [tickets, sprintFilter, activeSprint, awaitingSprint, mineOnly, blockedOnly, bugsOnly, recentOnly, overdueOnly, assigneeFilter, searchQuery, user?.id]);

  const ticketsByStatus = useMemo(() => {
    const map = new Map<string, TicketCardDTO[]>();
    for (const s of project?.statuses || []) {
      map.set(s.id, []);
    }
    for (const t of filteredTickets) {
      const list = map.get(t.statusId);
      if (list) list.push(t);
    }
    return map;
  }, [project?.statuses, filteredTickets]);

  function handleDragStart(event: DragStartEvent) {
    setActiveTicket(tickets.find((t) => t.id === event.active.id) ?? null);
    setActiveColumn(project?.statuses.find((s) => s.id === event.active.id) ?? null);
  }

  function moveColumn(id: string, toIndex: number) {
    if (!project || project.statuses[toIndex]?.id === id) return;
    const orderedIds = project.statuses.map((s) => s.id).filter((other) => other !== id);
    orderedIds.splice(toIndex, 0, id);
    void reorderStatuses({ projectKey, orderedIds });
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveTicket(null);
    setActiveColumn(null);
    if (!canDrag) return;
    const { active, over } = event;
    if (!over) return;

    const draggedId = String(active.id);
    const overId = String(over.id);

    if (project?.statuses.some((s) => s.id === draggedId)) {
      moveColumn(draggedId, project.statuses.findIndex((s) => s.id === overId));
      return;
    }

    const ticket = tickets.find((t) => t.id === draggedId);
    if (!ticket) return;

    // Determine target status column
    const targetStatus =
      project?.statuses.find((s) => s.id === overId) ||
      (() => {
        const overTicket = tickets.find((t) => t.id === overId);
        return overTicket ? project?.statuses.find((s) => s.id === overTicket.statusId) : null;
      })();

    if (!targetStatus || targetStatus.id === ticket.statusId) return;

    const patch = await getMovePatch(ticket, targetStatus.id);
    if (!patch) return;

    // The card moves at once, and moves back if a workflow rule rejects it
    const { error } = await updateTicket({
      key: ticket.key,
      patch,
      optimistic: { projectKey, changes: { statusId: targetStatus.id, status: targetStatus } },
    });
    if (!error) toast(`Moved ${ticket.key} → ${targetStatus.name}`);
  }

  async function handleQuickCreate(statusId: string, e: React.FormEvent) {
    e.preventDefault();
    if (!project || !quickTitle.trim()) return;
    const sprintId =
      sprintFilter === "active"
        ? activeSprint?.id ?? null
        : sprintFilter === "backlog" || sprintFilter === "all"
        ? null
        : sprintFilter;

    const { data: ticket } = await createTicket({
      projectId: project.id,
      statusId,
      sprintId,
      title: quickTitle.trim(),
      type: "TASK",
      priority: "MEDIUM",
      assigneeIds: quickAssigneeIds,
    });
    if (!ticket) return;
    setQuickTitle("");
    setQuickAssigneeIds([]);
    setQuickColId(null);
    toast(awaitingSprint ? `Created ${ticket.key} in the Backlog` : `Created ${ticket.key}`);
  }

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }

  if (!project) {
    return <MissingRecord what="Project" error={projectError} />;
  }

  const blockedCount = filteredTickets.filter((t) => t.isBlocked).length;

  return (
    <div className="flex h-[calc(100vh-57px)] flex-col overflow-hidden">
      <ProjectHeader
        projectKey={project.key}
        projectName={project.name}
        projectColor={project.color}
        description={project.description}
        actions={
          canDrag && (
            <button
              type="button"
              onClick={() =>
                openCreateTicket({
                  projectId: project.id,
                  sprintId: activeSprint?.id,
                })
              }
              className="btn-primary py-1.5 text-xs"
            >
              <Plus size={14} /> Add Ticket
            </button>
          )
        }
      />

      {/* Board Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface-elevated/70 px-4 py-2 lg:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter board…"
              className="input-field w-40 py-1.5 pl-8 text-xs"
            />
          </div>

          <TextField
            select
            size="small"
            value={sprintFilter}
            onChange={(e) => setSprintFilter(e.target.value)}
            sx={{ width: 190, "& .MuiOutlinedInput-root": { fontSize: "0.78rem", height: 34 }, "& .MuiSelect-select": { display: "block !important", lineHeight: "36px !important" } }}
          >
            <MenuItem value="active">{activeSprint ? `Active: ${activeSprint.name}` : "Active sprint"}</MenuItem>
            <MenuItem value="all">All Project Tickets</MenuItem>
            <MenuItem value="backlog">Backlog Only</MenuItem>
            {project.sprints
              .filter((s) => s.id !== activeSprint?.id)
              .map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name} ({s.status})
                </MenuItem>
              ))}
          </TextField>

          {/* Avatar stack quick filter */}
          <div className="hidden sm:flex items-center -space-x-1.5 pl-1">
            {users.slice(0, 5).map((u) => {
              const selected = assigneeFilter === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setAssigneeFilter(selected ? "" : u.id)}
                  title={`Filter by ${u.name}`}
                  className={cn(
                    "rounded-full transition hover:z-10 hover:scale-110",
                    selected && "z-10 ring-2 ring-brand-500 ring-offset-1"
                  )}
                >
                  <Avatar name={u.name} color={u.avatarColor} size="sm" />
                </button>
              );
            })}
          </div>

          <FilterChip active={mineOnly} onClick={() => setMineOnly((v) => !v)}>
            My Issues
          </FilterChip>
          <FilterChip
            active={blockedOnly}
            onClick={() => setBlockedOnly((v) => !v)}
            tone="red"
          >
            <AlertOctagon size={11} /> Blocked {blockedCount > 0 ? `(${blockedCount})` : ""}
          </FilterChip>
          <FilterChip active={bugsOnly} onClick={() => setBugsOnly((v) => !v)}>
            Bugs
          </FilterChip>
          <FilterChip active={recentOnly} onClick={() => setRecentOnly((v) => !v)}>
            Standup: 24h
          </FilterChip>
          <FilterChip active={overdueOnly} onClick={() => setOverdueOnly((v) => !v)} tone="red">
            Overdue
          </FilterChip>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-ink-muted">
          <span className="hidden 2xl:inline-flex items-center gap-1">
            <Sparkles size={11} className="text-brand-500" />
            {project.statuses.length} custom columns
          </span>
          <span className="font-mono font-semibold text-ink">{plural(filteredTickets.length, "issue")}</span>
        </div>
      </div>

      {awaitingSprint && (
        <p className="border-b border-border bg-surface-muted/40 px-4 py-2 text-xs text-ink-secondary lg:px-5">
          No sprint is active, so the board is empty. Start one from the{" "}
          <Link href={`/projects/${project.key}/backlog`} className="font-semibold text-brand-600 hover:underline">
            Backlog
          </Link>
          .
        </p>
      )}

      {/* Kanban Columns Canvas */}
      <div className="board-canvas flex-1 overflow-x-auto overflow-y-hidden px-4 py-3 lg:px-5">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex h-full items-start gap-3">
            {project.statuses.map((status) => {
              const colTickets = ticketsByStatus.get(status.id) || [];
              const overWip = status.wipLimit !== null && colTickets.length > status.wipLimit;

              return (
                <BoardColumn
                  key={status.id}
                  status={status}
                  tickets={colTickets}
                  overWip={overWip}
                  canEdit={Boolean(canDrag)}
                  menu={canManage && <ColumnMenu project={project} status={status} onMove={(toIndex) => moveColumn(status.id, toIndex)} />}
                  onOpenTicket={openTicket}
                  isQuickAdding={quickColId === status.id}
                  quickTitle={quickTitle}
                  quickSaving={isBusy("quick-create")}
                  users={users}
                  quickAssigneeIds={quickAssigneeIds}
                  onQuickAssigneesChange={setQuickAssigneeIds}
                  onStartQuickAdd={() => {
                    setQuickColId(status.id);
                    setQuickTitle("");
                    setQuickAssigneeIds([]);
                  }}
                  onQuickTitleChange={setQuickTitle}
                  onCancelQuickAdd={() => setQuickColId(null)}
                  onSubmitQuickAdd={submit("quick-create", (e) => handleQuickCreate(status.id, e))}
                />
              );
            })}
            {canManage && (
              <div className="shrink-0 pr-4 lg:pr-5">
                <AddColumnButton project={project} />
              </div>
            )}
          </div>

          <DragOverlay>
            {activeColumn && (
              <div className="flex h-full rotate-2 items-center gap-2 rounded-xl border border-brand-500 bg-surface-elevated px-3 shadow-popover">
                <ColumnTitle status={activeColumn} />
              </div>
            )}
            {activeTicket ? (
              <div className="w-[290px] rotate-2 opacity-95">
                <TicketCardView ticket={activeTicket} onClick={() => {}} isDragging />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
      {moveCommentDialog}
    </div>
  );
}

function ColumnTitle({ status }: { status: WorkflowStatusDTO }) {
  return (
    <>
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: status.color }} />
      <h3 className="truncate text-xs font-bold uppercase tracking-wide text-ink">{status.name}</h3>
    </>
  );
}

function BoardColumn({
  status,
  tickets,
  overWip,
  canEdit,
  menu,
  onOpenTicket,
  isQuickAdding,
  quickTitle,
  quickSaving,
  users,
  quickAssigneeIds,
  onQuickAssigneesChange,
  onStartQuickAdd,
  onQuickTitleChange,
  onCancelQuickAdd,
  onSubmitQuickAdd,
}: {
  status: WorkflowStatusDTO;
  tickets: TicketCardDTO[];
  overWip: boolean;
  canEdit: boolean;
  /** For people who may change the columns. They can also drag them by the title. */
  menu: React.ReactNode;
  onOpenTicket: (key: string) => void;
  isQuickAdding: boolean;
  quickTitle: string;
  quickSaving: boolean;
  users: SafeUser[];
  quickAssigneeIds: string[];
  onQuickAssigneesChange: (ids: string[]) => void;
  onStartQuickAdd: () => void;
  onQuickTitleChange: (v: string) => void;
  onCancelQuickAdd: () => void;
  onSubmitQuickAdd: (e: React.FormEvent) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id });
  const drag = useDraggable({ id: status.id, disabled: !menu });
  const totalPoints = tickets.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex h-full min-w-[250px] max-w-[440px] flex-1 flex-col rounded-xl border transition-colors",
        isOver
          ? "border-brand-500 bg-brand-50/40 dark:bg-brand-950/25"
          : overWip
          ? "border-amber-300 bg-amber-50/30 dark:border-amber-800/70 dark:bg-amber-950/15"
          : "border-border bg-surface-muted/60 dark:bg-surface-subtle/80",
        drag.isDragging && "opacity-40"
      )}
    >
      {/* Column Header */}
      <div ref={drag.setNodeRef} className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border/70">
        <div
          ref={drag.setActivatorNodeRef}
          {...drag.listeners}
          title={menu ? "Drag to move this column" : undefined}
          className={cn("flex min-w-0 flex-1 items-center gap-2", menu && "cursor-grab select-none")}
        >
          <ColumnTitle status={status} />
          <span
            className={cn(
              "inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-semibold",
              overWip
                ? "bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200"
                : "bg-surface-elevated text-ink-muted ring-1 ring-inset ring-border"
            )}
          >
            {tickets.length}
            {status.wipLimit ? `/${status.wipLimit}` : ""}
          </span>
        </div>
        {totalPoints > 0 && (
          <span className="font-mono text-[10px] font-medium text-ink-muted">
            {totalPoints} pt
          </span>
        )}
        {menu}
      </div>

      {/* Cards Scroll Stack */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {tickets.map((t) => (
          <DraggableTicketCard key={t.id} ticket={t} disabled={!canEdit} onClick={() => onOpenTicket(t.key)} />
        ))}

        {tickets.length === 0 && !isQuickAdding && (
          <div className="rounded-lg border border-dashed border-border-strong/60 px-3 py-6 text-center text-[11px] text-ink-muted">
            Drop tickets here
          </div>
        )}

        {isQuickAdding && (
          <form onSubmit={onSubmitQuickAdd} className="rounded-card border border-brand-400 bg-surface-elevated p-2.5 shadow-card space-y-2">
            <input
              autoFocus
              className="w-full bg-transparent text-xs font-medium text-ink placeholder:text-ink-muted focus:outline-none"
              placeholder="Ticket title… press Enter"
              value={quickTitle}
              disabled={quickSaving}
              onChange={(e) => onQuickTitleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onCancelQuickAdd();
              }}
            />
            <MultiAssigneeSelect
              users={users}
              label=""
              value={quickAssigneeIds}
              onChange={onQuickAssigneesChange}
              disabled={quickSaving}
            />
            <div className="flex items-center justify-end gap-1.5">
              <button type="button" onClick={onCancelQuickAdd} disabled={quickSaving} className="btn-ghost py-1 px-2 text-[11px]">
                Cancel
              </button>
              <LoadingButton
                type="submit"
                loading={quickSaving}
                disabled={quickTitle.trim().length < 2}
                className="btn-primary py-1 px-2.5 text-[11px]"
              >
                Add
              </LoadingButton>
            </div>
          </form>
        )}
      </div>

      {/* Column Footer Quick Add */}
      {canEdit && !isQuickAdding && (
        <div className="p-2 pt-0">
          <button
            type="button"
            onClick={onStartQuickAdd}
            className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-elevated hover:text-ink"
          >
            <Plus size={14} /> Create issue
          </button>
        </div>
      )}
    </div>
  );
}

function DraggableTicketCard({
  ticket,
  disabled,
  onClick,
}: {
  ticket: TicketCardDTO;
  disabled: boolean;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: ticket.id,
    disabled,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}>
      <TicketCardView ticket={ticket} onClick={onClick} />
    </div>
  );
}

function TicketCardView({
  ticket,
  onClick,
  isDragging = false,
}: {
  ticket: TicketCardDTO;
  onClick: () => void;
  isDragging?: boolean;
}) {
  const subtaskTotal = ticket._count?.subtasks ?? 0;
  const subtaskDone = ticket.subtaskDoneCount ?? 0;
  const overdue = isDueOverdue(ticket.dueDate, ticket.status.category === "DONE");

  return (
    <div
      onClick={onClick}
      className={cn(
        "group cursor-pointer rounded-card border bg-surface-elevated p-3 transition select-none",
        ticket.isBlocked
          ? "border-red-300 dark:border-red-800/80 ring-1 ring-red-200/70 dark:ring-red-900/40"
          : "border-border hover:border-brand-300 dark:hover:border-brand-700",
        isDragging ? "shadow-popover ring-2 ring-brand-500" : "shadow-card hover:shadow-card-hover"
      )}
    >
      {/* Top row: key + blocked / SLA badge */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-ink-muted">
          <TypeIcon type={ticket.type} size={13} />
          {ticket.key}
        </span>
        <div className="flex items-center gap-1">
          {ticket.isBlocked && <BlockedBadge blockers={ticket.blockers} compact />}
          {!ticket.isBlocked && (
            <SlaBadge
              priority={ticket.priority}
              createdAt={ticket.createdAt}
              resolvedAt={ticket.resolvedAt}
              isDone={ticket.status.category === "DONE"}
            />
          )}
        </div>
      </div>

      {/* Title */}
      <p className="mt-1.5 text-[13px] font-medium leading-snug text-ink line-clamp-2 group-hover:text-brand-700 dark:group-hover:text-brand-300">
        {ticket.title}
      </p>

      {/* Epic & Labels */}
      {(ticket.epic || ticket.labels.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {ticket.epic && (
            <span className="inline-flex items-center rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
              {ticket.epic.title.slice(0, 18)}
              {ticket.epic.title.length > 18 ? "…" : ""}
            </span>
          )}
          {ticket.labels.slice(0, 2).map(({ label }) => (
            <span
              key={label.id}
              className="inline-flex items-center gap-1 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: label.color }} />
              {label.name}
            </span>
          ))}
        </div>
      )}

      {/* Subtask progress bar */}
      {subtaskTotal > 0 && (
        <div className="mt-2.5 flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${Math.round((subtaskDone / subtaskTotal) * 100)}%` }}
            />
          </div>
          <span className="font-mono text-[10px] text-ink-muted">
            {subtaskDone}/{subtaskTotal}
          </span>
        </div>
      )}

      {/* Bottom metadata row */}
      <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2 text-[11px] text-ink-muted">
          <PriorityIcon priority={ticket.priority} size={13} />
          <StoryPointsBadge points={ticket.storyPoints} />
          {ticket.dueDate && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-[10px] font-medium",
                overdue ? "text-red-600 dark:text-red-400" : "text-ink-muted"
              )}
            >
              <Calendar size={10} />
              {formatCompactDate(ticket.dueDate)}
            </span>
          )}
          {ticket._count.comments > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[10px]">
              <MessageSquare size={10} />
              {ticket._count.comments}
            </span>
          )}
          {ticket._count.attachments > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[10px]">
              <Paperclip size={10} />
              {ticket._count.attachments}
            </span>
          )}
          {ticket._count.githubLinks > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400">
              <GitPullRequest size={10} />
              {ticket._count.githubLinks}
            </span>
          )}
        </div>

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
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  tone = "brand",
  children,
}: {
  active: boolean;
  onClick: () => void;
  tone?: "brand" | "red";
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
        active
          ? tone === "red"
            ? "border-red-500 bg-red-600 text-white"
            : "border-brand-500 bg-brand-600 text-white"
          : "border-border bg-surface-elevated text-ink-secondary hover:bg-surface-muted hover:text-ink"
      )}
    >
      {children}
    </button>
  );
}
