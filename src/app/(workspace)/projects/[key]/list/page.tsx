"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Checkbox, IconButton, Menu, MenuItem, Tooltip } from "@mui/material";
import { format } from "date-fns";
import { ArrowDown, ArrowUp, Columns3, Loader2, Plus, RotateCw, Search, UserRound } from "lucide-react";
import { useGetProjectQuery, useGetSprintsQuery } from "@/frontend/api/services/projects-api";
import { projectListFilters, useBulkUpdateTicketsMutation, useGetTicketsQuery, useUpdateTicketMutation } from "@/frontend/api/services/tickets-api";
import { useGetUsersQuery } from "@/frontend/api/services/workspace-api";
import { ProjectHeader } from "@/frontend/components/projects/ProjectHeader";
import { BulkSelect } from "@/frontend/components/tickets/BulkSelect";
import { StatusMenu } from "@/frontend/components/tickets/StatusMenu";
import { Avatar, BlockedBadge, PriorityIcon, StatusPill, TypeIcon } from "@/frontend/components/ui/Badges";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { SelectField } from "@/frontend/components/ui/PageParts";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import { useMoveComment } from "@/frontend/hooks/useMoveComment";
import { dayOf, formatDay } from "@/frontend/lib/calendar";
import { assigneesOf } from "@/frontend/lib/tickets";
import { useAppActions } from "@/frontend/store/hooks";
import { PRIORITY_META, TYPE_META } from "@/shared/constants";
import { roleAtLeast } from "@/shared/roles";
import type { SafeUser, TicketCardDTO, WorkflowStatusDTO } from "@/shared/types";
import { cn, isDueOverdue, plural } from "@/shared/utils";

// Stable fallback, so the memos below don't rerun while data loads
const NO_TICKETS: TicketCardDTO[] = [];
const UNASSIGNED = "unassigned";
const VISIBLE_PEOPLE = 5;
const HIDDEN_COLUMNS_KEY = "pyticket_list_hidden_columns";

const PRIORITIES = (Object.keys(PRIORITY_META) as Array<keyof typeof PRIORITY_META>).sort((a, b) => PRIORITY_META[a].rank - PRIORITY_META[b].rank);
const TYPES = Object.keys(TYPE_META) as Array<keyof typeof TYPE_META>;
const isDone = (t: TicketCardDTO) => t.status.category === "DONE";
const formatMoment = (iso: string) => format(new Date(iso), "MMM d, yyyy, h:mm a");

type ColumnId = "assignee" | "reporter" | "priority" | "status" | "resolution" | "created" | "updated" | "due" | "sprint" | "points";
type SortId = ColumnId | "work";

/** What each column sorts by. Null goes last. */
const COLUMNS: Array<{ id: ColumnId; label: string; width: number; startsHidden?: boolean; value: (t: TicketCardDTO) => string | number | null }> = [
  { id: "assignee", label: "Assignee", width: 190, value: (t) => assigneesOf(t)[0]?.name.toLowerCase() ?? null },
  { id: "reporter", label: "Reporter", width: 180, value: (t) => t.reporter?.name.toLowerCase() ?? null },
  { id: "priority", label: "Priority", width: 110, value: (t) => PRIORITY_META[t.priority].rank },
  { id: "status", label: "Status", width: 160, value: (t) => t.status.order },
  { id: "resolution", label: "Resolution", width: 115, value: (t) => (isDone(t) ? 0 : 1) },
  { id: "created", label: "Created", width: 185, value: (t) => t.createdAt },
  { id: "updated", label: "Updated", width: 185, value: (t) => t.updatedAt },
  { id: "due", label: "Due date", width: 120, value: (t) => (t.dueDate ? dayOf(t.dueDate) : null) },
  { id: "sprint", label: "Sprint", width: 170, startsHidden: true, value: (t) => t.sprint?.name.toLowerCase() ?? null },
  { id: "points", label: "Story points", width: 120, startsHidden: true, value: (t) => t.storyPoints },
];

const GROUPS = {
  status: { label: "Status", of: (t: TicketCardDTO) => ({ name: t.status.name, order: t.status.order }) },
  assignee: { label: "Assignee", of: (t: TicketCardDTO) => ({ name: assigneesOf(t)[0]?.name ?? "Unassigned", order: assigneesOf(t).length > 0 ? 0 : 1 }) },
  priority: { label: "Priority", of: (t: TicketCardDTO) => ({ name: PRIORITY_META[t.priority].label, order: PRIORITY_META[t.priority].rank }) },
  type: { label: "Type", of: (t: TicketCardDTO) => ({ name: TYPE_META[t.type].label, order: TYPES.indexOf(t.type) }) },
  sprint: { label: "Sprint", of: (t: TicketCardDTO) => ({ name: t.sprint?.name ?? "Backlog", order: t.sprint ? 0 : 1 }) },
};
type GroupBy = keyof typeof GROUPS | "";

function sortTickets(tickets: TicketCardDTO[], sort: { by: SortId; descending: boolean } | null): TicketCardDTO[] {
  // Without a chosen column they stay in the order of the backlog
  if (!sort) return tickets;
  const value = sort.by === "work" ? (t: TicketCardDTO) => t.number : COLUMNS.find((c) => c.id === sort.by)!.value;
  return [...tickets].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === y) return a.number - b.number;
    if (x === null) return 1;
    if (y === null) return -1;
    return (x < y ? -1 : 1) * (sort.descending ? -1 : 1);
  });
}

function groupTickets(tickets: TicketCardDTO[], by: GroupBy): Array<{ name: string; tickets: TicketCardDTO[] }> {
  if (!by) return [{ name: "", tickets }];
  const groups = new Map<string, { name: string; order: number; tickets: TicketCardDTO[] }>();
  for (const t of tickets) {
    const { name, order } = GROUPS[by].of(t);
    const group = groups.get(name) ?? { name, order, tickets: [] };
    group.tickets.push(t);
    groups.set(name, group);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export default function ListPage() {
  const projectKey = String(useParams<{ key: string }>().key || "").toUpperCase();
  const { toast, openTicket, openCreateTicket } = useAppActions();
  const live = useLivePolling();
  const { currentData: project, isFetching: projectFetching, error: projectError } = useGetProjectQuery(projectKey);
  const { currentData: tickets = NO_TICKETS, isLoading, isFetching, refetch } = useGetTicketsQuery(projectListFilters(projectKey), live);
  const { currentData: sprints = [] } = useGetSprintsQuery(projectKey);
  const { data: users = [] } = useGetUsersQuery();
  const [updateTicket] = useUpdateTicketMutation();
  const [bulkUpdate, { isLoading: bulkApplying }] = useBulkUpdateTicketsMutation();
  const { getMovePatch, moveCommentDialog } = useMoveComment(project);

  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [priority, setPriority] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("");
  const [sort, setSort] = useState<{ by: SortId; descending: boolean } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [columnsAt, setColumnsAt] = useState<HTMLElement | null>(null);
  const [hidden, setHidden] = useState<string[]>(COLUMNS.filter((c) => c.startsHidden).map((c) => c.id));
  // Read after the first render, because the server can't know it
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(HIDDEN_COLUMNS_KEY) ?? "null");
      if (Array.isArray(saved)) setHidden(saved.map(String));
    } catch {
      // Unreadable: keep the usual columns
    }
  }, []);

  const everyone = useMemo(() => {
    const byId = new Map(tickets.flatMap(assigneesOf).map((u) => [u.id, u]));
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [tickets]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const found = tickets.filter((t) => {
      if (status && t.statusId !== status) return false;
      if (type && t.type !== type) return false;
      if (priority && t.priority !== priority) return false;
      if (people.length > 0) {
        const ids = assigneesOf(t).map((u) => u.id);
        if (!(ids.length > 0 ? ids : [UNASSIGNED]).some((id) => people.includes(id))) return false;
      }
      return !q || t.key.toLowerCase().includes(q) || t.title.toLowerCase().includes(q);
    });
    return sortTickets(found, sort);
  }, [tickets, search, status, type, priority, people, sort]);
  const groups = useMemo(() => groupTickets(shown, groupBy), [shown, groupBy]);

  if ((projectFetching && !project) || isLoading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <MissingRecord what="Project" error={projectError} />;

  const canEdit = roleAtLeast(project.myRole, "MEMBER");
  const columns = COLUMNS.filter((c) => !hidden.includes(c.id));
  // Only rows in sight, so a bulk change never touches a ticket that a filter hides
  const selected = shown.filter((t) => selectedIds.includes(t.id));
  const isFiltered = Boolean(search.trim() || people.length || status || type || priority);
  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  function clearFilters() {
    setSearch("");
    setPeople([]);
    setStatus("");
    setType("");
    setPriority("");
  }

  function toggleColumn(id: ColumnId) {
    const next = toggle(hidden, id);
    setHidden(next);
    localStorage.setItem(HIDDEN_COLUMNS_KEY, JSON.stringify(next));
  }

  // Up, down, then back to the order of the backlog
  const sortBy = (by: SortId) => setSort((now) => (now?.by !== by ? { by, descending: false } : now.descending ? null : { by, descending: true }));

  async function changeStatus(ticket: TicketCardDTO, next: WorkflowStatusDTO) {
    if (next.id === ticket.statusId) return;
    const patch = await getMovePatch(ticket, next.id);
    if (!patch) return;
    const { error } = await updateTicket({ key: ticket.key, patch, optimistic: { projectKey, changes: { statusId: next.id, status: next } } });
    if (!error) toast(`Moved ${ticket.key} → ${next.name}`);
  }

  async function applyBulk(change: Record<string, unknown>, message: string) {
    const { data, error } = await bulkUpdate({ ticketIds: selected.map((t) => t.id), ...change });
    if (error) return;
    toast(data.count === 0 ? "No changes needed" : `${message} (${plural(data.count, "ticket")})`);
    setSelectedIds([]);
  }

  const heading = (id: SortId, label: string) => {
    const active = sort?.by === id;
    const Icon = active && sort.descending ? ArrowDown : ArrowUp;
    return (
      <button type="button" onClick={() => sortBy(id)} className="group/sort inline-flex items-center gap-1 font-semibold hover:text-ink">
        {label} <Icon size={13} className={active ? "" : "opacity-0 group-hover/sort:opacity-40 group-focus-visible/sort:opacity-40"} />
      </button>
    );
  };
  const ariaSort = (id: SortId) => (sort?.by === id ? (sort.descending ? "descending" : "ascending") : undefined);

  const HEAD = "sticky top-0 z-[2] h-10 border-b border-r border-border bg-surface-muted px-3 text-xs text-ink-secondary last:border-r-0";
  const CELL = "h-11 truncate border-b border-r border-border px-3 last:border-r-0";
  // The ticket stays in sight while the other columns scroll. Phones are too narrow for that.
  const PINNED_CHECK = "w-11 !px-0 text-center md:sticky md:left-0";
  const PINNED_WORK = "md:sticky md:left-11";

  return (
    <div className="flex flex-col md:h-[calc(100vh-57px)]">
      <ProjectHeader projectKey={project.key} projectName={project.name} projectColor={project.color} description={project.description} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4 lg:px-5">
        <div className="flex flex-wrap items-center gap-2">
          {selected.length > 0 ? (
            <>
              <strong className="mr-1 text-[13px] text-ink">{selected.length} selected</strong>
              <BulkSelect label="Set Status…" disabled={bulkApplying} options={project.statuses.map((s) => ({ value: s.id, label: s.name }))} onPick={(id, name) => applyBulk({ statusId: id }, `Moved to ${name}`)} />
              <BulkSelect label="Set Priority…" disabled={bulkApplying} options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_META[p].label }))} onPick={(value, name) => applyBulk({ priority: value }, `Priority set to ${name}`)} />
              <BulkSelect
                label="Assign To…"
                disabled={bulkApplying}
                options={[{ value: "", label: "Unassigned" }, ...users.filter((u) => u.isActive).map((u) => ({ value: u.id, label: u.name }))]}
                onPick={(id, name) => applyBulk({ assigneeId: id || null }, id ? `Assigned to ${name}` : "Unassigned")}
              />
              <BulkSelect
                label="Move To Sprint…"
                disabled={bulkApplying}
                options={[{ value: "backlog", label: "Backlog" }, ...sprints.filter((s) => s.status !== "COMPLETED").map((s) => ({ value: s.id, label: s.name }))]}
                onPick={(id, name) => applyBulk({ sprintId: id }, `Moved to ${name}`)}
              />
              <button type="button" className="btn-ghost" onClick={() => setSelectedIds([])}>Clear</button>
            </>
          ) : (
            <>
              <div className="relative w-full sm:w-44">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                <input className="input-field pl-8" aria-label="Search this list" placeholder="Search list…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div role="group" aria-label="Filter by assignee" className="flex items-center -space-x-1.5 px-1">
                <PersonFilter label="Unassigned" active={people.includes(UNASSIGNED)} onClick={() => setPeople((p) => toggle(p, UNASSIGNED))}>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-border-strong bg-surface-elevated text-ink-muted"><UserRound size={13} /></span>
                </PersonFilter>
                {everyone.slice(0, VISIBLE_PEOPLE).map((u) => (
                  <PersonFilter key={u.id} label={u.name} active={people.includes(u.id)} onClick={() => setPeople((p) => toggle(p, u.id))}>
                    <Avatar name={u.name} color={u.avatarColor} />
                  </PersonFilter>
                ))}
              </div>
              <SelectField label="Status" hideLabel value={status} onChange={setStatus} className="w-32">
                <MenuItem value="">All statuses</MenuItem>
                {project.statuses.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </SelectField>
              <SelectField label="Type" hideLabel value={type} onChange={setType} className="w-28">
                <MenuItem value="">All types</MenuItem>
                {TYPES.map((t) => <MenuItem key={t} value={t}>{TYPE_META[t].label}</MenuItem>)}
              </SelectField>
              <SelectField label="Priority" hideLabel value={priority} onChange={setPriority} className="w-32">
                <MenuItem value="">All priorities</MenuItem>
                {PRIORITIES.map((p) => <MenuItem key={p} value={p}>{PRIORITY_META[p].label}</MenuItem>)}
              </SelectField>
              <SelectField label="Group by" hideLabel value={groupBy} onChange={(value) => setGroupBy(value as GroupBy)} className="w-40">
                <MenuItem value="">No grouping</MenuItem>
                {Object.entries(GROUPS).map(([id, g]) => <MenuItem key={id} value={id}>Group: {g.label}</MenuItem>)}
              </SelectField>
              {isFiltered && <button type="button" className="btn-ghost" onClick={clearFilters}>Clear</button>}
              <button type="button" aria-haspopup="menu" className="btn-secondary ml-auto" onClick={(e) => setColumnsAt(e.currentTarget)}><Columns3 size={14} /> Columns</button>
              <Menu anchorEl={columnsAt} open={Boolean(columnsAt)} onClose={() => setColumnsAt(null)}>
                {COLUMNS.map((c) => (
                  <MenuItem key={c.id} dense role="menuitemcheckbox" aria-checked={!hidden.includes(c.id)} onClick={() => toggleColumn(c.id)}>
                    <Checkbox size="small" tabIndex={-1} checked={!hidden.includes(c.id)} sx={{ p: 0.5, mr: 0.5 }} /> {c.label}
                  </MenuItem>
                ))}
              </Menu>
            </>
          )}
        </div>

        <section aria-label="Tickets" className="card flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-auto">
            {/* Separate borders, because joined ones don't move with pinned cells */}
            <table className="w-full table-fixed border-separate border-spacing-0 text-left text-[13px]" style={{ minWidth: (canEdit ? 44 : 0) + 340 + columns.reduce((sum, c) => sum + c.width, 0) }}>
              <thead>
                <tr>
                  {canEdit && (
                    <th scope="col" className={cn(HEAD, PINNED_CHECK, "md:z-[3]")}>
                      <input type="checkbox" aria-label="Select all tickets" className="align-middle" checked={shown.length > 0 && selected.length === shown.length} onChange={(e) => setSelectedIds(e.target.checked ? shown.map((t) => t.id) : [])} />
                    </th>
                  )}
                  <th scope="col" aria-sort={ariaSort("work")} className={cn(HEAD, PINNED_WORK, !canEdit && "md:left-0", "md:z-[3]")}>{heading("work", "Work")}</th>
                  {columns.map((c) => <th key={c.id} scope="col" aria-sort={ariaSort(c.id)} className={HEAD} style={{ width: c.width }}>{heading(c.id, c.label)}</th>)}
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <React.Fragment key={group.name}>
                    {groupBy && (
                      <tr>
                        <th scope="colgroup" colSpan={columns.length + (canEdit ? 2 : 1)} className="h-9 border-b border-border bg-surface-muted/60 px-3 text-xs font-bold text-ink">
                          <span className="sticky left-3 inline-flex items-center gap-2">{group.name} <span className="count">{group.tickets.length}</span></span>
                        </th>
                      </tr>
                    )}
                    {group.tickets.map((t) => {
                      const isSelected = selectedIds.includes(t.id);
                      // Pinned cells need a solid background, or the others show through
                      const background = isSelected ? "bg-[#eaf3fb] dark:bg-[#123a60]" : "bg-surface-elevated group-hover:bg-surface-muted";
                      return (
                        <tr key={t.id} className="group">
                          {canEdit && (
                            <td className={cn(CELL, PINNED_CHECK, background, "md:z-[1]")}>
                              <input type="checkbox" aria-label={`Select ${t.key}`} className="align-middle" checked={isSelected} onChange={() => setSelectedIds((ids) => toggle(ids, t.id))} />
                            </td>
                          )}
                          <td className={cn(CELL, PINNED_WORK, !canEdit && "md:left-0", background, "md:z-[1]")}>
                            <div className="flex min-w-0 items-center gap-2">
                              <TypeIcon type={t.type} size={15} />
                              <button type="button" onClick={() => openTicket(t.key)} title={t.title} className="flex min-w-0 items-center gap-2.5 text-left hover:underline">
                                <span className={cn("shrink-0 font-medium text-[#1a6fbe] dark:text-[#6face0]", isDone(t) && "line-through")}>{t.key}</span>
                                <span className="truncate text-ink">{t.title}</span>
                              </button>
                              {t.isBlocked && <BlockedBadge blockers={t.blockers} compact />}
                            </div>
                          </td>
                          {columns.map((c) => (
                            <td key={c.id} className={cn(CELL, background, "text-ink-secondary")}>
                              <Cell column={c.id} ticket={t} statuses={canEdit ? project.statuses : null} onChangeStatus={(next) => changeStatus(t, next)} />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && (
              <p className="px-4 py-12 text-center text-[13px] text-ink-muted">{isFiltered ? "No tickets match these filters." : "No tickets yet."}</p>
            )}
          </div>
          <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-t border-border px-2 text-[13px] text-ink-secondary">
            {canEdit ? <button type="button" className="btn-ghost !h-8" onClick={() => openCreateTicket({ projectId: project.id })}><Plus size={15} /> Create</button> : <span />}
            <span className="flex items-center gap-1">
              {/* The server sends at most 500 */}
              <span role="status">{shown.length} of {tickets.length >= 500 ? "the first 500" : tickets.length}</span>
              <Tooltip title="Refresh" arrow>
                <IconButton size="small" aria-label="Refresh" onClick={() => refetch()}><RotateCw size={14} className={isFetching ? "animate-spin" : ""} /></IconButton>
              </Tooltip>
            </span>
          </div>
        </section>
      </div>
      {moveCommentDialog}
    </div>
  );
}

function PersonFilter({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} aria-pressed={active} title={label} onClick={onClick} className={cn("rounded-full transition hover:z-10 hover:scale-110", active && "z-10 ring-2 ring-[#1a6fbe] ring-offset-1")}>
      {children}
    </button>
  );
}

function Person({ user, more = 0 }: { user: SafeUser; more?: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={user.name} color={user.avatarColor} />
      <span className="truncate text-ink">{user.name}</span>
      {more > 0 && <span className="count shrink-0">+{more}</span>}
    </span>
  );
}

function Cell({
  column,
  ticket: t,
  statuses,
  onChangeStatus,
}: {
  column: ColumnId;
  ticket: TicketCardDTO;
  /** Null when the user may not change it */
  statuses: WorkflowStatusDTO[] | null;
  onChangeStatus: (status: WorkflowStatusDTO) => void;
}) {
  const none = <span className="text-ink-muted">None</span>;
  switch (column) {
    case "assignee": {
      const [first, ...others] = assigneesOf(t);
      return first ? <span title={[first, ...others].map((u) => u.name).join(", ")}><Person user={first} more={others.length} /></span> : <span className="text-ink-muted">Unassigned</span>;
    }
    case "reporter":
      return t.reporter ? <Person user={t.reporter} /> : none;
    case "priority":
      return <span className="flex items-center gap-1.5"><PriorityIcon priority={t.priority} size={15} /> {PRIORITY_META[t.priority].label}</span>;
    case "status":
      return statuses ? <StatusMenu ticket={t} statuses={statuses} onChange={onChangeStatus} /> : <StatusPill name={t.status.name} color={t.status.color} />;
    case "resolution":
      return isDone(t) ? "Done" : <span className="text-ink-muted">Unresolved</span>;
    case "created":
      return formatMoment(t.createdAt);
    case "updated":
      return formatMoment(t.updatedAt);
    case "due":
      return t.dueDate ? <span className={isDueOverdue(`${dayOf(t.dueDate)}T23:59:59`, isDone(t)) ? "font-medium text-red-700 dark:text-red-300" : ""}>{formatDay(t.dueDate)}</span> : none;
    case "sprint":
      return t.sprint?.name ?? <span className="text-ink-muted">Backlog</span>;
    case "points":
      return t.storyPoints ?? none;
  }
}
