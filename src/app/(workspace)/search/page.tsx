"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MenuItem, TextField } from "@mui/material";
import { AlertOctagon, Loader2, RotateCcw, Search } from "lucide-react";
import { SavedSearches } from "@/frontend/components/search/SavedSearches";
import { skipToken } from "@reduxjs/toolkit/query";
import { useGetProjectsQuery, useGetSprintsQuery } from "@/frontend/api/services/projects-api";
import { useBulkUpdateTicketsMutation, useGetTicketsQuery } from "@/frontend/api/services/tickets-api";
import { useGetUsersQuery } from "@/frontend/api/services/workspace-api";
import { useDebouncedValue } from "@/frontend/hooks/useDebouncedValue";
import { useAppActions } from "@/frontend/store/hooks";
import {
  AvatarStack,
  BlockedBadge,
  PriorityIcon,
  SlaBadge,
  StatusPill,
  StoryPointsBadge,
  TypeIcon,
} from "@/frontend/components/ui/Badges";
import { roleAtLeast } from "@/shared/roles";
import { cn } from "@/shared/utils";
import type { SearchFilters } from "@/shared/types/api";

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="flex h-[60vh] items-center justify-center"><Loader2 size={24} className="animate-spin text-brand-600" /></div>}>
      <SearchContent />
    </Suspense>
  );
}

function SearchContent() {
  const params = useSearchParams();
  const { openTicket, toast } = useAppActions();
  const { data: projects = [] } = useGetProjectsQuery({ compact: true });
  const { data: users = [] } = useGetUsersQuery();
  const [bulkUpdate, { isLoading: bulkApplying }] = useBulkUpdateTicketsMutation();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const editableProjectIds = new Set(projects.filter((p) => roleAtLeast(p.myRole, "MEMBER")).map((p) => p.id));

  function toggleSelect(id: string) {
    setSelectedIds((curr) => (curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id]));
  }

  async function applyBulk(payload: Record<string, unknown>, msg: string) {
    if (selected.length === 0) return;
    const { data, error } = await bulkUpdate({ ticketIds: selected.map((t) => t.id), ...payload });
    if (error) return;
    toast(data.count === 0 ? "No changes needed" : `${msg} (${data.count} ticket${data.count === 1 ? "" : "s"})`);
    setSelectedIds([]);
  }

  const [q, setQ] = useState(params.get("q") || "");
  const [projectKey, setProjectKey] = useState(params.get("projectKey") || "");
  const [type, setType] = useState(params.get("type") || "");
  const [priority, setPriority] = useState(params.get("priority") || "");
  const [assigneeId, setAssigneeId] = useState(params.get("assigneeId") || "");
  const [blockedOnly, setBlockedOnly] = useState(params.get("blocked") === "true");
  const [mineOnly, setMineOnly] = useState(params.get("mine") === "true");
  const [openOnly, setOpenOnly] = useState(params.get("open") === "true");
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  const filters = useMemo<SearchFilters>(
    () => ({
      q: q.trim(),
      projectKey,
      type,
      priority,
      assigneeId,
      blocked: blockedOnly,
      mine: mineOnly,
      open: openOnly,
      unassigned: unassignedOnly,
    }),
    [q, projectKey, type, priority, assigneeId, blockedOnly, mineOnly, openOnly, unassignedOnly]
  );
  const activeFilters = useDebouncedValue(filters, 180);
  const { currentData, isFetching } = useGetTicketsQuery({ includeSubtasks: true, ...activeFilters });
  const tickets = currentData ?? [];
  const loading = isFetching && !currentData;

  // Only tickets that are listed and editable, so a bulk change never touches one that is out of sight
  const editable = tickets.filter((t) => editableProjectIds.has(t.projectId));
  const selected = editable.filter((t) => selectedIds.includes(t.id));
  // Statuses and sprints belong to a project, so they can be set only within one
  const bulkProject = selected.every((t) => t.projectId === selected[0]?.projectId)
    ? projects.find((p) => p.id === selected[0]?.projectId)
    : undefined;
  const assignable = users.filter((u) => u.isActive).map((u) => ({ value: u.id, label: u.name }));
  const { currentData: bulkSprints = [] } = useGetSprintsQuery(bulkProject?.key ?? skipToken);

  function resetFilters() {
    setQ("");
    setProjectKey("");
    setType("");
    setPriority("");
    setAssigneeId("");
    setBlockedOnly(false);
    setMineOnly(false);
    setOpenOnly(false);
    setUnassignedOnly(false);
  }

  function applyFilters(f: SearchFilters) {
    setQ(f.q);
    setProjectKey(f.projectKey);
    setType(f.type);
    setPriority(f.priority);
    setAssigneeId(f.assigneeId);
    setBlockedOnly(f.blocked);
    setMineOnly(f.mine);
    setOpenOnly(f.open);
    setUnassignedOnly(f.unassigned);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-5 lg:p-7">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Search Tickets</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Find any ticket across every project by key, title, description, or comment.
        </p>
      </div>

      {/* Saved Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <PresetBtn active={mineOnly && openOnly} onClick={() => { resetFilters(); setMineOnly(true); setOpenOnly(true); }}>
          My Open Issues
        </PresetBtn>
        <PresetBtn active={blockedOnly} onClick={() => { resetFilters(); setBlockedOnly(true); setOpenOnly(true); }} tone="red">
          <AlertOctagon size={12} /> Blocked Across Workspace
        </PresetBtn>
        <PresetBtn active={priority === "CRITICAL" && type === "BUG"} onClick={() => { resetFilters(); setPriority("CRITICAL"); setType("BUG"); }}>
          Critical Bugs
        </PresetBtn>
        <PresetBtn active={unassignedOnly} onClick={() => { resetFilters(); setUnassignedOnly(true); setOpenOnly(true); }}>
          Unassigned
        </PresetBtn>
        <button type="button" onClick={resetFilters} className="btn-ghost py-1 text-xs">
          <RotateCcw size={12} /> Reset
        </button>
      </div>

      <SavedSearches filters={filters} onApply={applyFilters} />

      {/* Search & Facet Bar */}
      <div className="card p-4 space-y-3">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            className="input-field py-2.5 pl-10 text-sm"
            placeholder="Search PYT-7, SSO, webhook, burndown…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 pt-1">
          <TextField
            select
            fullWidth
            size="small"
            label="Project"
            value={projectKey}
            onChange={(e) => setProjectKey(e.target.value)}
            slotProps={{
              inputLabel: { shrink: true },
              select: { displayEmpty: true, notched: true },
            }}
          >
            <MenuItem value="">All Projects</MenuItem>
            {projects.map((p) => (
              <MenuItem key={p.id} value={p.key}>
                {p.name} ({p.key})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            fullWidth
            size="small"
            label="Type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            slotProps={{
              inputLabel: { shrink: true },
              select: { displayEmpty: true, notched: true },
            }}
          >
            <MenuItem value="">All Types</MenuItem>
            <MenuItem value="EPIC">Epic</MenuItem>
            <MenuItem value="STORY">Story</MenuItem>
            <MenuItem value="TASK">Task</MenuItem>
            <MenuItem value="BUG">Bug</MenuItem>
            <MenuItem value="SUBTASK">Subtask</MenuItem>
          </TextField>
          <TextField
            select
            fullWidth
            size="small"
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            slotProps={{
              inputLabel: { shrink: true },
              select: { displayEmpty: true, notched: true },
            }}
          >
            <MenuItem value="">All Priorities</MenuItem>
            <MenuItem value="CRITICAL">Critical</MenuItem>
            <MenuItem value="HIGH">High</MenuItem>
            <MenuItem value="MEDIUM">Medium</MenuItem>
            <MenuItem value="LOW">Low</MenuItem>
          </TextField>
          <TextField
            select
            fullWidth
            size="small"
            label="Assignee"
            value={assigneeId}
            onChange={(e) => {
              setAssigneeId(e.target.value);
              setMineOnly(false);
              setUnassignedOnly(false);
            }}
            slotProps={{
              inputLabel: { shrink: true },
              select: { displayEmpty: true, notched: true },
            }}
          >
            <MenuItem value="">Any Assignee</MenuItem>
            {users.map((u) => (
              <MenuItem key={u.id} value={u.id}>
                {u.name}
              </MenuItem>
            ))}
          </TextField>
          <label className="inline-flex h-[36px] w-full items-center gap-2 rounded-[6px] border border-border-strong bg-surface-elevated px-2.5 text-[13px] font-medium cursor-pointer hover:border-[#3d8ad1]">
            <input type="checkbox" checked={blockedOnly} onChange={(e) => setBlockedOnly(e.target.checked)} />
            Blocked only
          </label>
        </div>
      </div>

      {/* Results Table */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-xs font-medium text-ink-muted">
          <div className="flex items-center gap-2.5">
            {editable.length > 0 && (
              <input
                type="checkbox"
                checked={selected.length === editable.length}
                onChange={(e) => setSelectedIds(e.target.checked ? editable.map((t) => t.id) : [])}
                aria-label="Select all tickets"
              />
            )}
            <span>
              {loading ? "Searching…" : `${tickets.length} matching ticket${tickets.length === 1 ? "" : "s"}`}
              {selected.length > 0 && (
                <strong className="ml-2 text-[#1a6fbe]">· {selected.length} selected</strong>
              )}
            </span>
          </div>

          {/* Bulk Action Bar */}
          {selected.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <BulkSelect
                label="Set Status…"
                disabled={bulkApplying || !bulkProject}
                title={bulkProject ? undefined : "Select tickets from one project to change their status"}
                options={(bulkProject?.statuses ?? []).map((s) => ({ value: s.id, label: s.name }))}
                onPick={(id, name) => applyBulk({ statusId: id }, `Moved to ${name}`)}
              />
              <BulkSelect
                label="Set Priority…"
                disabled={bulkApplying}
                options={["Critical", "High", "Medium", "Low"].map((p) => ({ value: p.toUpperCase(), label: p }))}
                onPick={(priority, name) => applyBulk({ priority }, `Priority set to ${name}`)}
              />
              <BulkSelect
                label="Assign To…"
                disabled={bulkApplying}
                options={[{ value: "", label: "Unassigned" }, ...assignable]}
                onPick={(id, name) => applyBulk({ assigneeId: id || null }, id ? `Assigned to ${name}` : "Unassigned")}
              />
              <BulkSelect
                label="+ Add Assignee…"
                disabled={bulkApplying}
                options={assignable}
                onPick={(id, name) => applyBulk({ addAssigneeId: id }, `Added ${name}`)}
              />
              <BulkSelect
                label="Move To Sprint…"
                disabled={bulkApplying}
                title={bulkProject ? undefined : "Select tickets from one project to choose a sprint"}
                options={[
                  { value: "backlog", label: "Backlog" },
                  ...bulkSprints.filter((s) => s.status !== "COMPLETED").map((s) => ({ value: s.id, label: s.name })),
                ]}
                onPick={(id, name) => applyBulk({ sprintId: id }, `Moved to ${name}`)}
              />
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="btn-ghost text-xs"
              >
                Clear
              </button>
            </div>
          )}
        </div>
        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 size={22} className="animate-spin text-brand-600" />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {tickets.map((t) => (
              <div
                key={t.id}
                className={cn(
                  "flex w-full flex-wrap items-center gap-3 px-4 py-2.5 text-left text-xs transition hover:bg-surface-muted/50 sm:flex-nowrap",
                  selectedIds.includes(t.id) && "bg-[#eaf3fb]/70 dark:bg-[#0a3a66]/35"
                )}
              >
                {editableProjectIds.has(t.projectId) && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(t.id)}
                    onChange={() => toggleSelect(t.id)}
                    aria-label={`Select ${t.key}`}
                  />
                )}
                <button
                  type="button"
                  onClick={() => openTicket(t.key)}
                  className="flex flex-1 min-w-0 items-center gap-3 text-left"
                >
                  <TypeIcon type={t.type} />
                  <span className="font-mono font-semibold text-ink-muted w-16 shrink-0">{t.key}</span>
                  <span className="flex-1 truncate text-[13px] font-medium text-ink min-w-[180px]">{t.title}</span>
                  {t.isBlocked && <BlockedBadge blockers={t.blockers} compact />}
                  <SlaBadge
                    priority={t.priority}
                    createdAt={t.createdAt}
                    resolvedAt={t.resolvedAt}
                    isDone={t.status.category === "DONE"}
                  />
                  {t.project && (
                    <span className="hidden md:inline-flex items-center gap-1 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-secondary">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.project.color }} />
                      {t.project.key}
                    </span>
                  )}
                  <PriorityIcon priority={t.priority} />
                  <StoryPointsBadge points={t.storyPoints} />
                  <StatusPill name={t.status.name} color={t.status.color} />
                  <AvatarStack
                    users={
                      t.assignees && t.assignees.length > 0
                        ? t.assignees.map((a) => a.user)
                        : t.assignee
                        ? [t.assignee]
                        : []
                    }
                    size="sm"
                    max={3}
                  />
                </button>
              </div>
            ))}
            {tickets.length === 0 && (
              <p className="p-10 text-center text-xs text-ink-muted">
                No tickets matched your filters. Try adjusting your search query.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/** A menu that applies the picked option at once and then shows its label again. */
function BulkSelect({
  label,
  options,
  onPick,
  disabled,
  title,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  onPick: (value: string, label: string) => void;
  disabled: boolean;
  title?: string;
}) {
  return (
    <span title={title}>
      <TextField
        select
        size="small"
        value=""
        disabled={disabled}
        sx={{ minWidth: 140 }}
        slotProps={{
          select: { displayEmpty: true, renderValue: () => label, inputProps: { "aria-label": label } },
        }}
      >
        {/* The value stays "", so picking is handled per option. This also lets "" itself be an option. */}
        {options.map((o) => (
          <MenuItem key={o.value} value={o.value} selected={false} onClick={() => onPick(o.value, o.label)}>
            {o.label}
          </MenuItem>
        ))}
      </TextField>
    </span>
  );
}

function PresetBtn({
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
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
        active
          ? tone === "red"
            ? "border-red-600 bg-red-600 text-white"
            : "border-brand-600 bg-brand-600 text-white"
          : "border-border bg-surface-elevated text-ink-secondary hover:bg-surface-muted"
      )}
    >
      {children}
    </button>
  );
}
