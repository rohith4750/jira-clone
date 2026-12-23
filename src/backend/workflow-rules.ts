import type { UserRole } from "@prisma/client";
import prisma from "@/backend/prisma";
import { roleAtLeast } from "@/shared/roles";

export interface StatusMove {
  ticket: { key: string; projectId: string; statusId: string };
  toStatusId: string;
  /** Primary assignee the ticket will have once the change is saved */
  assigneeId: string | null;
  comment?: string;
  /** The user's role in the ticket's project */
  role: UserRole;
}

/**
 * Checks status changes against each project's workflow rules.
 * Every endpoint that changes a ticket's status must call this before saving.
 * Returns the first violation, or null when every move is allowed.
 */
export async function findBlockedMove(
  requested: StatusMove[]
): Promise<{ ticketKey: string; error: string; status: 400 | 403 } | null> {
  const moves = requested.filter((m) => m.toStatusId !== m.ticket.statusId);
  if (moves.length === 0) return null;

  const toStatusIds = Array.from(new Set(moves.map((m) => m.toStatusId)));
  const [statuses, rules] = await Promise.all([
    prisma.workflowStatus.findMany({
      where: { id: { in: toStatusIds } },
      select: { id: true, name: true, projectId: true },
    }),
    prisma.workflowRule.findMany({ where: { toStatusId: { in: toStatusIds } } }),
  ]);

  for (const { ticket, toStatusId, assigneeId, comment, role } of moves) {
    const target = statuses.find((s) => s.id === toStatusId);
    if (!target || target.projectId !== ticket.projectId) {
      return { ticketKey: ticket.key, error: "Invalid target workflow status", status: 400 };
    }

    for (const rule of rules) {
      if (rule.projectId !== ticket.projectId || rule.toStatusId !== toStatusId) continue;
      if (rule.fromStatusId && rule.fromStatusId !== ticket.statusId) continue;

      if (rule.requiredRole && !roleAtLeast(role, rule.requiredRole)) {
        return {
          ticketKey: ticket.key,
          error: rule.description || `Moving to "${target.name}" requires ${rule.requiredRole} role.`,
          status: 403,
        };
      }
      if (rule.requireAssignee && !assigneeId) {
        return {
          ticketKey: ticket.key,
          error: rule.description || `Assign someone to this ticket before moving to "${target.name}".`,
          status: 400,
        };
      }
      if (rule.requireComment && !comment?.trim()) {
        return {
          ticketKey: ticket.key,
          error: rule.description || `A transition comment is required to move to "${target.name}".`,
          status: 400,
        };
      }
    }
  }

  return null;
}
