import type { GithubLinkStatus } from "@prisma/client";
import prisma from "@/backend/prisma";
import { captureSprintSnapshot, dispatchSlackEvent, logActivity, notifyFollowers, runAutomations } from "@/backend/ticket-events";
import { getProjectRole } from "@/backend/project-access";
import type { SessionPayload } from "@/backend/auth";
import { findBlockedMove } from "@/backend/workflow-rules";
import { findTicketKeys, pullRequestKeys } from "@/shared/repos";
import type { TicketMove } from "@/shared/types/repo";

export interface LinkedPull {
  number: number;
  title: string;
  /** The description. A ticket named only here is linked but never moved. */
  body: string;
  url: string;
  branch: string;
  author: string;
  status: Extract<GithubLinkStatus, "OPEN" | "MERGED" | "CLOSED">;
  /** Merged into the main branch, so the work is finished */
  isFinished: boolean;
}

/**
 * Links a pull request to the tickets it names, and moves the ones in its title or
 * branch to Done once it is finished. Safe to repeat: PyRepo and the webhook both report a merge.
 */
export async function syncPullRequest(projectIds: string[], pr: LinkedPull, session: SessionPayload | null): Promise<{ keys: string[]; moves: TicketMove[] }> {
  const toMove = pullRequestKeys(pr);
  const keys = Array.from(new Set([...toMove, ...findTicketKeys(pr.body)]));
  if (keys.length === 0) return { keys: [], moves: [] };

  const tickets = await prisma.ticket.findMany({
    where: { key: { in: keys }, projectId: { in: projectIds } },
    include: { status: true },
  });
  const moves: TicketMove[] = [];
  for (const ticket of tickets) {
    await linkPull(ticket.id, pr);
    if (pr.isFinished && toMove.includes(ticket.key) && ticket.status.category !== "DONE") {
      moves.push(await moveToDone(ticket, pr, session));
    }
  }
  return { keys: tickets.map((t) => t.key), moves };
}

async function linkPull(ticketId: string, pr: LinkedPull) {
  const data = { title: pr.title.slice(0, 180), branch: pr.branch, author: pr.author, status: pr.status };
  await prisma.$transaction(async (tx) => {
    // Locks the ticket, so two reports at the same moment don't both add the link
    await tx.$queryRaw`SELECT "id" FROM "Ticket" WHERE "id" = ${ticketId} FOR UPDATE`;
    const { count } = await tx.githubLink.updateMany({ where: { ticketId, kind: "PR", url: pr.url }, data });
    if (count === 0) await tx.githubLink.create({ data: { ...data, ticketId, kind: "PR", externalId: `#${pr.number}`, url: pr.url } });
  });
}

type MovableTicket = NonNullable<Awaited<ReturnType<typeof findTicket>>>;
const findTicket = (id: string) => prisma.ticket.findUnique({ where: { id }, include: { status: true } });

async function moveToDone(ticket: MovableTicket, pr: LinkedPull, session: SessionPayload | null): Promise<TicketMove> {
  const stay = (reason: string): TicketMove => ({ key: ticket.key, movedTo: null, reason });
  const done = await prisma.workflowStatus.findFirst({
    where: { projectId: ticket.projectId, category: "DONE" },
    orderBy: { order: "asc" },
  });
  if (!done) return stay("This project has no Done status.");

  const blocked = await findBlockedMove([
    {
      ticket,
      toStatusId: done.id,
      assigneeId: ticket.assigneeId,
      comment: `Merged in pull request #${pr.number}`,
      // GitHub doesn't say which of our users merged it, so it gets no more than a member may do
      role: session ? await getProjectRole(session, ticket.projectId) : "MEMBER",
    },
  ]);
  if (blocked) return stay(blocked.error);

  // Only if nobody moved it in the meantime
  const { count } = await prisma.ticket.updateMany({
    where: { id: ticket.id, statusId: ticket.statusId },
    data: { statusId: done.id, resolvedAt: new Date() },
  });
  if (count === 0) return stay("Someone else just moved it.");

  const actor = { userId: session?.userId ?? ticket.reporterId, name: session?.name ?? "GitHub" };
  const { projectId } = ticket;
  await logActivity({
    ticketId: ticket.id,
    projectId,
    actorId: actor.userId,
    action: "STATUS_CHANGED",
    field: "status",
    oldValue: ticket.status.name,
    newValue: done.name,
    metadata: { pullRequest: pr.number },
  });
  await notifyFollowers({
    ticket,
    actor,
    audience: "assignees and watchers",
    type: "STATUS_CHANGED",
    title: `${ticket.key} moved to ${done.name}`,
    message: `Pull request #${pr.number} was merged, so "${ticket.title}" moved from ${ticket.status.name} to ${done.name}.`,
  });
  const event = {
    projectId,
    ticketId: ticket.id,
    ticketKey: ticket.key,
    actorId: actor.userId,
    context: { statusName: done.name, statusId: done.id, priority: ticket.priority, type: ticket.type, title: ticket.title },
  };
  await runAutomations({ ...event, triggerEvent: "STATUS_CHANGED" });
  if (ticket.type === "SUBTASK") await runAutomations({ ...event, triggerEvent: "SUBTASK_COMPLETED" });
  await captureSprintSnapshot(ticket.sprintId);
  await dispatchSlackEvent({
    projectId,
    event: "STATUS_CHANGED",
    ticketId: ticket.id,
    message: `🔄 *${ticket.key}* moved from *${ticket.status.name}* → *${done.name}*: pull request #${pr.number} was merged (${ticket.title})`,
  });
  return { key: ticket.key, movedTo: done.name, reason: null };
}
