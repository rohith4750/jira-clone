"use client";

import React from "react";
import { Avatar as MuiAvatar, AvatarGroup, Chip, Tooltip } from "@mui/material";
import {
  AlertOctagon,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Bug,
  CheckSquare,
  CornerDownRight,
  Equal,
  Flame,
  Zap,
} from "lucide-react";
import { TicketPriority, TicketType, UserRole } from "@prisma/client";
import { computeSlaStatus } from "@/shared/sla";
import { cn, getInitials } from "@/shared/utils";
import { PRIORITY_META, ROLE_META, TYPE_META } from "@/shared/constants";

export function TypeIcon({
  type,
  className,
  size = 14,
}: {
  type: TicketType;
  className?: string;
  size?: number;
}) {
  switch (type) {
    case "EPIC":
      return <Zap size={size} className={cn("text-violet-600 dark:text-violet-400 shrink-0", className)} />;
    case "STORY":
      return <BookOpen size={size} className={cn("text-emerald-600 dark:text-emerald-400 shrink-0", className)} />;
    case "BUG":
      return <Bug size={size} className={cn("text-[#d64545] dark:text-[#f7cccc] shrink-0", className)} />;
    case "SUBTASK":
      return <CornerDownRight size={size} className={cn("text-[#0e9cb0] dark:text-[#54cedc] shrink-0", className)} />;
    case "TASK":
    default:
      return <CheckSquare size={size} className={cn("text-[#1a6fbe] dark:text-[#6face0] shrink-0", className)} />;
  }
}

export function TypeBadge({ type }: { type: TicketType }) {
  const meta = TYPE_META[type];
  return (
    <span className={cn("badge", meta.bg)}>
      <TypeIcon type={type} size={11} />
      {meta.label}
    </span>
  );
}

export function PriorityIcon({
  priority,
  size = 13,
  className,
}: {
  priority: TicketPriority;
  size?: number;
  className?: string;
}) {
  switch (priority) {
    case "CRITICAL":
      return <Flame size={size} className={cn("text-[#d64545] shrink-0", className)} />;
    case "HIGH":
      return <ArrowUp size={size} className={cn("text-orange-600 dark:text-orange-400 shrink-0", className)} />;
    case "MEDIUM":
      return <Equal size={size} className={cn("text-[#e0a106] shrink-0", className)} />;
    case "LOW":
    default:
      return <ArrowDown size={size} className={cn("text-[#66758c] shrink-0", className)} />;
  }
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  const meta = PRIORITY_META[priority];
  return (
    <span className={cn("badge", meta.bg, meta.darkBg)}>
      <PriorityIcon priority={priority} size={11} />
      {meta.label}
    </span>
  );
}

export function BlockedBadge({
  blockers,
  compact = false,
}: {
  blockers?: Array<{ key: string; title?: string }>;
  compact?: boolean;
}) {
  const titleText =
    blockers && blockers.length > 0
      ? `Blocked by: ${blockers.map((b) => `${b.key}${b.title ? ` (${b.title})` : ""}`).join(", ")}`
      : "Blocked by unresolved ticket";

  return (
    <Tooltip title={titleText} arrow placement="top">
      <Chip
        size="small"
        color="error"
        icon={<AlertOctagon size={11} style={{ color: "#ffffff", marginLeft: 5 }} />}
        label={compact ? "Blocked" : `Blocked${blockers && blockers.length > 0 ? ` (${blockers.length})` : ""}`}
        sx={{
          height: 20,
          fontSize: "0.63rem",
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.04em",
          borderRadius: "5px",
          "& .MuiChip-label": { px: 0.75 },
        }}
      />
    </Tooltip>
  );
}

export function StatusPill({
  name,
  color,
  className,
}: {
  name: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink whitespace-nowrap",
        className
      )}
    >
      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
      {name}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const meta = ROLE_META[role];
  return <span className={cn("badge", meta.badge)}>{meta.label}</span>;
}

export function Avatar({
  name,
  color = "#1a6fbe",
  size = "sm",
  className,
}: {
  name: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = { xs: 20, sm: 24, md: 32, lg: 40 };
  const fontSizes = { xs: 9, sm: 10, md: 12, lg: 14 };
  return (
    <Tooltip title={name} arrow placement="top">
      <MuiAvatar
        className={className}
        sx={{
          width: dims[size],
          height: dims[size],
          fontSize: fontSizes[size],
          fontWeight: 700,
          bgcolor: color,
          color: "#ffffff",
          border: "2px solid var(--surface-elevated)",
          flexShrink: 0,
        }}
      >
        {getInitials(name)}
      </MuiAvatar>
    </Tooltip>
  );
}

export function AvatarStack({
  users,
  size = "sm",
  max = 3,
}: {
  users: Array<{ id: string; name: string; avatarColor?: string }>;
  size?: "xs" | "sm" | "md";
  max?: number;
}) {
  if (!users || users.length === 0) {
    return (
      <span
        className="h-6 w-6 rounded-full border border-dashed border-border-strong shrink-0"
        title="Unassigned"
      />
    );
  }
  const dims = { xs: 20, sm: 24, md: 28 };
  const fontSizes = { xs: 9, sm: 10, md: 11 };

  return (
    <AvatarGroup
      max={max}
      sx={{
        "& .MuiAvatar-root": {
          width: dims[size],
          height: dims[size],
          fontSize: fontSizes[size],
          fontWeight: 700,
          border: "2px solid var(--surface-elevated)",
        },
        "& .MuiAvatarGroup-avatar:first-of-type": {
          bgcolor: "#0a2540",
          color: "#ffffff",
        },
      }}
    >
      {users.map((u) => (
        <Tooltip key={u.id} title={u.name} arrow placement="top">
          <MuiAvatar sx={{ bgcolor: u.avatarColor || "#1a6fbe", color: "#ffffff" }}>
            {getInitials(u.name)}
          </MuiAvatar>
        </Tooltip>
      ))}
    </AvatarGroup>
  );
}

export function StoryPointsBadge({ points }: { points: number | null | undefined }) {
  if (points === null || points === undefined) return null;
  return (
    <Tooltip title={`${points} story point${points === 1 ? "" : "s"}`} arrow>
      <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-full bg-surface-muted px-1.5 font-mono text-[10px] font-semibold text-ink-secondary ring-1 ring-inset ring-border">
        {points}
      </span>
    </Tooltip>
  );
}

export function SlaBadge({
  priority,
  createdAt,
  resolvedAt,
  isDone = false,
}: {
  priority: TicketPriority;
  createdAt: string | Date;
  resolvedAt?: string | Date | null;
  isDone?: boolean;
}) {
  const sla = computeSlaStatus({ priority, createdAt, resolvedAt, isDone });
  if (isDone || sla.state === "ON_TRACK") return null;

  const isBreached = sla.state === "BREACHED";
  return (
    <Tooltip
      title={`${sla.targetHours}h SLA target · ${Math.round(sla.elapsedHours)}h elapsed`}
      arrow
      placement="top"
    >
      <span
        className={cn(
          "inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide whitespace-nowrap",
          isBreached
            ? "bg-[#fcebeb] text-[#8f2828] border border-[#f7cccc] dark:bg-[#8f2828]/40 dark:text-[#f7cccc] dark:border-[#b83434]"
            : "bg-[#fcf3e0] text-[#8a6104] border border-[#f7e2b0] dark:bg-[#8a6104]/35 dark:text-[#f7e2b0] dark:border-[#b98205]"
        )}
      >
        {sla.label}
      </span>
    </Tooltip>
  );
}
