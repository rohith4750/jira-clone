import type { Prisma, TicketType } from "@prisma/client";
import prisma from "@/backend/prisma";

/**
 * Where a ticket sits: Epic → Story / Task / Bug → Subtask.
 *
 * - An epic spans sprints, so it has no sprint, epic or parent of its own.
 * - A story, task or bug may belong to an epic and to a sprint (none = Product Backlog).
 * - A subtask always has a story, task or bug as its parent, and is in that parent's sprint.
 */
export interface Placement {
  type: TicketType;
  sprintId: string | null;
  epicId: string | null;
  parentId: string | null;
}

type PlacementResult =
  | { placement: Placement; error?: undefined }
  | { placement?: undefined; error: string };

/**
 * Applies `change` to a ticket's current placement and checks the result.
 * Asking for something the rules forbid is an error; values left over from
 * the ticket's previous type are cleared.
 */
export async function resolvePlacement(params: {
  projectId: string;
  change: Partial<Placement>;
  /** Omit for a new ticket. */
  current?: Placement & { id: string };
}): Promise<PlacementResult> {
  const { projectId, change, current } = params;
  const type = change.type ?? current?.type ?? "TASK";

  if (current && type !== current.type) {
    if (type === "EPIC" || type === "SUBTASK") {
      const subtasks = await prisma.ticket.count({ where: { parentId: current.id } });
      if (subtasks > 0) {
        return { error: `This ticket has subtasks, so it can't become ${type === "EPIC" ? "an epic" : "a subtask"}.` };
      }
    }
    if (current.type === "EPIC") {
      const children = await prisma.ticket.count({ where: { epicId: current.id } });
      if (children > 0) {
        return { error: "This epic still has tickets linked to it. Move them out before changing its type." };
      }
    }
  }

  if (type === "EPIC") {
    if (change.sprintId) return { error: "An epic can't be put in a sprint. Add its stories, tasks or bugs instead." };
    if (change.epicId) return { error: "An epic can't belong to another epic." };
    if (change.parentId) return { error: "An epic can't have a parent ticket." };
    return { placement: { type, sprintId: null, epicId: null, parentId: null } };
  }

  if (type === "SUBTASK") {
    const parentId = change.parentId !== undefined ? change.parentId : current?.parentId;
    if (!parentId) return { error: "A subtask needs a parent. Add it from inside a story, task or bug." };

    const parent = await prisma.ticket.findUnique({
      where: { id: parentId },
      select: { id: true, projectId: true, type: true, sprintId: true },
    });
    if (!parent || parent.projectId !== projectId || parent.id === current?.id) {
      return { error: "Parent ticket not found in this project." };
    }
    if (parent.type === "EPIC" || parent.type === "SUBTASK") {
      return { error: "A subtask's parent must be a story, task or bug." };
    }
    if (change.sprintId !== undefined && change.sprintId !== parent.sprintId) {
      return { error: "A subtask stays in its parent's sprint. Move the parent ticket instead." };
    }
    if (change.epicId) return { error: "A subtask gets its epic from its parent ticket." };
    return { placement: { type, sprintId: parent.sprintId, epicId: null, parentId } };
  }

  if (change.parentId) return { error: "Only a subtask can have a parent ticket." };

  if (change.epicId) {
    const epic = await prisma.ticket.findUnique({
      where: { id: change.epicId },
      select: { projectId: true, type: true },
    });
    if (!epic || epic.projectId !== projectId || epic.type !== "EPIC") {
      return { error: "Epic not found in this project." };
    }
  }
  if (change.sprintId) {
    const sprint = await prisma.sprint.findUnique({
      where: { id: change.sprintId },
      select: { projectId: true },
    });
    if (!sprint || sprint.projectId !== projectId) return { error: "Sprint not found in this project." };
  }

  return {
    placement: {
      type,
      sprintId: (change.sprintId !== undefined ? change.sprintId : current?.sprintId) ?? null,
      epicId: (change.epicId !== undefined ? change.epicId : current?.epicId) ?? null,
      parentId: null,
    },
  };
}

/** Puts tickets in a sprint (null = Product Backlog), and their subtasks with them. */
export async function moveToSprint(tx: Prisma.TransactionClient, ticketIds: string[], sprintId: string | null) {
  if (ticketIds.length === 0) return;
  await tx.ticket.updateMany({
    where: { OR: [{ id: { in: ticketIds } }, { parentId: { in: ticketIds } }] },
    data: { sprintId },
  });
}
