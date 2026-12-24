import { Prisma } from "@prisma/client";
import { SAFE_USER_SELECT } from "@/backend/auth";
import { computeBlockedInfo } from "@/backend/ticket-events";

export const TICKET_CARD_INCLUDE = {
  project: { select: { id: true, key: true, name: true, color: true } },
  status: true,
  sprint: { select: { id: true, name: true, status: true } },
  epic: { select: { id: true, key: true, title: true, priority: true } },
  parent: { select: { id: true, key: true, title: true } },
  release: { select: { id: true, name: true, status: true } },
  assignee: { select: SAFE_USER_SELECT },
  assignees: {
    include: { user: { select: SAFE_USER_SELECT } },
    orderBy: { assignedAt: "asc" as const },
  },
  reporter: { select: SAFE_USER_SELECT },
  labels: { include: { label: true } },
  incomingLinks: {
    where: { type: "BLOCKS" as const },
    include: {
      sourceTicket: {
        select: {
          id: true,
          projectId: true,
          key: true,
          title: true,
          status: { select: { name: true, category: true, color: true } },
        },
      },
    },
  },
  subtasks: {
    select: {
      id: true,
      status: { select: { category: true } },
    },
  },
  _count: {
    select: {
      comments: true,
      attachments: true,
      subtasks: true,
      githubLinks: true,
    },
  },
} satisfies Prisma.TicketInclude;

export type RawTicketCard = Prisma.TicketGetPayload<{
  include: typeof TICKET_CARD_INCLUDE;
}>;

/**
 * Links can cross projects. A linked ticket in a project the user can't open keeps
 * its key, so a blocked ticket still explains itself, but not its title.
 */
export function hideIfForeign<T extends { projectId: string; title: string }>(ticket: T, visibleIds: Set<string> | null): T {
  if (!visibleIds || visibleIds.has(ticket.projectId)) return ticket;
  return { ...ticket, title: "In a project you don't have access to", ...("assignee" in ticket ? { assignee: null } : {}) };
}

/** `visibleIds` are the projects the user can open, from getVisibleProjectIds */
export function serializeTicketCard(t: RawTicketCard, visibleIds: Set<string> | null) {
  const { isBlocked, blockers } = computeBlockedInfo({
    incomingLinks: t.incomingLinks.map((l) => ({ ...l, sourceTicket: hideIfForeign(l.sourceTicket, visibleIds) })),
  });
  const subtaskDoneCount = t.subtasks.filter((s) => s.status.category === "DONE").length;
  const { incomingLinks: _incoming, subtasks: _subtasks, ...rest } = t;
  void _incoming;
  void _subtasks;
  return {
    ...rest,
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    isBlocked,
    blockers,
    subtaskDoneCount,
  };
}
