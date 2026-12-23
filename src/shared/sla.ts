import type { TicketPriority } from "@prisma/client";

export const SLA_HOURS_BY_PRIORITY: Record<TicketPriority, number> = {
  CRITICAL: 4,
  HIGH: 24,
  MEDIUM: 72,
  LOW: 168,
};

export type SlaState = "MET" | "ON_TRACK" | "AT_RISK" | "BREACHED";

export interface SlaStatus {
  state: SlaState;
  targetHours: number;
  elapsedHours: number;
  remainingHours: number;
  label: string;
}

export function computeSlaStatus(params: {
  priority: TicketPriority;
  createdAt: string | Date;
  resolvedAt?: string | Date | null;
  isDone?: boolean;
}): SlaStatus {
  const targetHours = SLA_HOURS_BY_PRIORITY[params.priority] ?? 72;
  const created = new Date(params.createdAt).getTime();
  const end = params.isDone && params.resolvedAt ? new Date(params.resolvedAt).getTime() : Date.now();
  const elapsedHours = Math.max(0, (end - created) / (1000 * 60 * 60));
  const remainingHours = targetHours - elapsedHours;

  if (params.isDone) {
    return {
      state: elapsedHours <= targetHours ? "MET" : "BREACHED",
      targetHours,
      elapsedHours,
      remainingHours,
      label: elapsedHours <= targetHours ? "SLA Met" : "SLA Missed",
    };
  }

  if (remainingHours <= 0) {
    const overdue = Math.abs(remainingHours);
    return {
      state: "BREACHED",
      targetHours,
      elapsedHours,
      remainingHours,
      label: overdue >= 24 ? `SLA -${Math.round(overdue / 24)}d` : `SLA -${Math.max(1, Math.round(overdue))}h`,
    };
  }

  const ratio = elapsedHours / targetHours;
  if (ratio >= 0.75) {
    return {
      state: "AT_RISK",
      targetHours,
      elapsedHours,
      remainingHours,
      label: remainingHours >= 24 ? `SLA ${Math.ceil(remainingHours / 24)}d left` : `SLA ${Math.max(1, Math.round(remainingHours))}h left`,
    };
  }

  return {
    state: "ON_TRACK",
    targetHours,
    elapsedHours,
    remainingHours,
    label: remainingHours >= 24 ? `${Math.ceil(remainingHours / 24)}d SLA` : `${Math.max(1, Math.round(remainingHours))}h SLA`,
  };
}

export function formatDuration(mins: number): string {
  if (mins <= 0) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
