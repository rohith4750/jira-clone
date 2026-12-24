"use client";

import React, { useState } from "react";
import Link from "next/link";
import { IconButton, Menu, MenuItem } from "@mui/material";
import { AlertOctagon, /* FileCode2, */ FileText, Kanban, ListTodo, MoreHorizontal, Pencil, Settings, Trash2, Zap } from "lucide-react";
import { Avatar } from "@/frontend/components/ui/Badges";
import type { ProjectSummaryDTO } from "@/shared/types";
import { plural } from "@/shared/utils";

const MENU_ITEM = "!gap-2.5 !text-[13px]";

/** One project: how far it is, what its team works on now, and the ways in. Clicking it opens the board. */
export function ProjectCard({
  project: p,
  canManage,
  deleting,
  onEdit,
  onDelete,
}: {
  project: ProjectSummaryDTO;
  canManage: boolean;
  deleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);
  const { totalTickets, doneTickets, inProgressTickets, blockedTickets, activeSprintName, progressPct } = p.stats;
  const base = `/projects/${p.key}`;
  const parts = [
    { label: "done", count: doneTickets, color: "bg-emerald-500" },
    { label: "in progress", count: inProgressTickets, color: "bg-[#1a6fbe] dark:bg-[#6face0]" },
    { label: "to do", count: totalTickets - doneTickets - inProgressTickets, color: "bg-border-strong" },
  ];
  const links = [
    { href: `${base}/board`, label: "Board", icon: Kanban },
    { href: `${base}/backlog`, label: "Backlog", icon: ListTodo },
    { href: `${base}/pages`, label: "Docs", icon: FileText },
    // PyRepo is switched off
    // ...(p.githubRepo ? [{ href: `/repos/${p.key}`, label: "Code", icon: FileCode2 }] : []),
  ];
  const choose = (action: () => void) => () => {
    setMenuAt(null);
    action();
  };

  return (
    <article aria-label={p.name} className="card card-link relative flex flex-col">
      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-3 pt-3.5">
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-sm font-extrabold text-white" style={{ backgroundColor: p.color }}>
            {p.key.slice(0, 2)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold leading-5 text-ink">
              <Link href={`${base}/board`} title={p.name} className="row-link block truncate">{p.name}</Link>
            </h2>
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
              <span className="font-mono">{p.key}</span>·
              <Avatar name={p.lead.name} color={p.lead.avatarColor} size="xs" />
              <span className="truncate">Led by {p.lead.name}</span>
            </div>
          </div>
          <IconButton size="small" aria-label={`More for ${p.name}`} aria-haspopup="menu" onClick={(e) => setMenuAt(e.currentTarget)} className="!relative !z-[1] !-mr-1.5">
            <MoreHorizontal size={18} />
          </IconButton>
          <Menu anchorEl={menuAt} open={Boolean(menuAt)} onClose={() => setMenuAt(null)}>
            <MenuItem component={Link} href={`${base}/settings`} className={MENU_ITEM} onClick={() => setMenuAt(null)}>
              <Settings size={15} /> Workflow and settings
            </MenuItem>
            {canManage && <MenuItem className={MENU_ITEM} onClick={choose(onEdit)}><Pencil size={15} /> Edit project</MenuItem>}
            {canManage && (
              <MenuItem className={MENU_ITEM} disabled={deleting || totalTickets > 0} onClick={choose(onDelete)}>
                <Trash2 size={15} />
                <span>
                  Delete project
                  {totalTickets > 0 && <span className="block text-xs">Can&apos;t be deleted: it has {plural(totalTickets, "ticket")}</span>}
                </span>
              </MenuItem>
            )}
          </Menu>
        </div>

        {p.description && <p className="truncate text-[13px] leading-5 text-ink-secondary" title={p.description}>{p.description}</p>}

        <div className="mt-auto space-y-2">
          <div className="flex items-center gap-2">
            {activeSprintName ? (
              <span className="tag tone-blue min-w-0 !shrink" title={activeSprintName}><Zap size={12} className="shrink-0" /> <span className="truncate leading-4">{activeSprintName}</span></span>
            ) : (
              <span className="tag tone-gray">No active sprint</span>
            )}
            {blockedTickets > 0 && <span className="tag tone-red"><AlertOctagon size={12} /> {blockedTickets} blocked</span>}
            <span className="ml-auto shrink-0 text-[13px] text-ink-muted">
              {totalTickets === 0 ? "No tickets yet" : <><strong className="font-bold text-ink">{progressPct}%</strong> done</>}
            </span>
          </div>
          {/* The same numbers are written out below */}
          <div aria-hidden className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-surface-muted">
            {parts.map((part) => part.count > 0 && <span key={part.label} className={part.color} style={{ flexGrow: part.count }} />)}
          </div>
          {totalTickets > 0 && (
            <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-ink-muted">
              {parts.map((part) => (
                <li key={part.label} className="flex items-center gap-1.5">
                  <span aria-hidden className={`h-2 w-2 rounded-full ${part.color}`} /> {part.count} {part.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <nav aria-label={`Open ${p.name}`} className="relative z-[1] flex border-t border-border p-1">
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={label} href={href} className="btn-ghost !h-8 min-w-0 flex-1 !px-1.5"><Icon size={14} className="shrink-0" /> {label}</Link>
        ))}
      </nav>
    </article>
  );
}
