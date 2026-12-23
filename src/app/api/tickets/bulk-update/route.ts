import { NextRequest, NextResponse, after } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole, getProjectRoles } from "@/backend/project-access";
import {
  captureSprintSnapshot,
  createNotification,
  dispatchSlackEvent,
  logActivity,
  notifyFollowers,
  runAutomations,
} from "@/backend/ticket-events";
import { moveToSprint } from "@/backend/ticket-hierarchy";
import { bulkUpdateSchema } from "@/backend/validations";
import { findBlockedMove } from "@/backend/workflow-rules";

const TICKET_SELECT = {
  id: true,
  key: true,
  title: true,
  type: true,
  priority: true,
  parentId: true,
  projectId: true,
  statusId: true,
  assigneeId: true,
  sprintId: true,
  status: { select: { name: true, category: true } },
  sprint: { select: { name: true } },
  assignees: {
    select: { userId: true, user: { select: { name: true } } },
    orderBy: { assignedAt: "asc" as const },
  },
} satisfies Prisma.TicketSelect;

/** Applies one change to many tickets. Either all of them change or none do. */
export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const parsed = bulkUpdateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid bulk update" }, { status: 400 });
  }
  const { priority, statusId, assigneeId, addAssigneeId } = parsed.data;
  const ticketIds = Array.from(new Set(parsed.data.ticketIds));
  const sprintId = parsed.data.sprintId === "backlog" ? null : parsed.data.sprintId;

  const before = await prisma.ticket.findMany({ where: { id: { in: ticketIds } }, select: TICKET_SELECT });
  if (before.length !== ticketIds.length) {
    return NextResponse.json(
      { error: "Some of these tickets no longer exist. Refresh the list and try again." },
      { status: 409 }
    );
  }

  const projectIds = before.map((t) => t.projectId);
  const denied = await denyUnlessProjectRole(auth.session, projectIds, "MEMBER");
  if (denied) return denied;

  const newAssigneeId = assigneeId ?? addAssigneeId;
  if (newAssigneeId) {
    const assignee = await prisma.user.findUnique({ where: { id: newAssigneeId }, select: { isActive: true } });
    if (!assignee?.isActive) {
      return NextResponse.json({ error: "This person can't be assigned. Their account isn't active." }, { status: 400 });
    }
  }

  if (statusId) {
    const roles = await getProjectRoles(auth.session, projectIds);
    // Bulk edits carry no comment, so moves that require one must be made ticket by ticket
    const blocked = await findBlockedMove(
      before.map((ticket) => ({
        ticket,
        toStatusId: statusId,
        assigneeId: assigneeId !== undefined ? assigneeId : ticket.assigneeId ?? addAssigneeId ?? null,
        role: roles.get(ticket.projectId) ?? auth.session.role,
      }))
    );
    if (blocked) {
      return NextResponse.json(
        { error: `${blocked.ticketKey}: ${blocked.error} No tickets were changed.` },
        { status: blocked.status }
      );
    }
  }

  if (sprintId !== undefined) {
    // A subtask may move only along with its parent
    const stray = before.find((t) => t.type === "SUBTASK" && !(t.parentId && ticketIds.includes(t.parentId)));
    if (stray) {
      return NextResponse.json(
        { error: `${stray.key} is a subtask and stays in its parent's sprint. Move the parent ticket instead.` },
        { status: 400 }
      );
    }
    if (sprintId) {
      const epic = before.find((t) => t.type === "EPIC");
      if (epic) {
        return NextResponse.json({ error: `${epic.key} is an epic and can't be put in a sprint.` }, { status: 400 });
      }
      const sprint = await prisma.sprint.findUnique({ where: { id: sprintId }, select: { projectId: true } });
      if (!sprint || before.some((t) => t.projectId !== sprint.projectId)) {
        return NextResponse.json({ error: "Sprint not found in these tickets' project." }, { status: 400 });
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    const selected = { id: { in: ticketIds } };
    if (priority) await tx.ticket.updateMany({ where: selected, data: { priority } });
    if (statusId) {
      const target = await tx.workflowStatus.findUniqueOrThrow({ where: { id: statusId }, select: { category: true } });
      await tx.ticket.updateMany({
        where: { ...selected, statusId: { not: statusId } },
        data: { statusId, resolvedAt: target.category === "DONE" ? new Date() : null },
      });
    }
    if (sprintId !== undefined) await moveToSprint(tx, ticketIds, sprintId);
    if (assigneeId !== undefined) {
      await tx.ticketAssignee.deleteMany({ where: { ticketId: { in: ticketIds } } });
      await tx.ticket.updateMany({ where: selected, data: { assigneeId } });
    }
    if (newAssigneeId) {
      await tx.ticketAssignee.createMany({
        data: ticketIds.map((ticketId) => ({ ticketId, userId: newAssigneeId })),
        skipDuplicates: true,
      });
      await tx.ticket.updateMany({ where: { ...selected, assigneeId: null }, data: { assigneeId: newAssigneeId } });
    }
  });

  const saved = await prisma.ticket.findMany({ where: { id: { in: ticketIds } }, select: TICKET_SELECT });
  const afterById = new Map(saved.map((t) => [t.id, t]));
  const assigneeNames = (t: (typeof before)[number]) => t.assignees.map((a) => a.user.name).join(", ") || "Unassigned";

  const changed = before.flatMap((old) => {
    const now = afterById.get(old.id);
    if (!now) return [];
    const changes = [
      { action: "STATUS_CHANGED", field: "status", oldValue: old.status.name, newValue: now.status.name, differs: old.statusId !== now.statusId },
      { action: "FIELD_UPDATED", field: "priority", oldValue: old.priority, newValue: now.priority, differs: old.priority !== now.priority },
      { action: "SPRINT_CHANGED", field: "sprint", oldValue: old.sprint?.name ?? "Backlog", newValue: now.sprint?.name ?? "Backlog", differs: old.sprintId !== now.sprintId },
      { action: "ASSIGNEE_CHANGED", field: "assignees", oldValue: assigneeNames(old), newValue: assigneeNames(now), differs: assigneeNames(old) !== assigneeNames(now) },
    ].filter((c) => c.differs);
    return changes.length > 0 ? [{ old, now, changes }] : [];
  });

  for (const { old, changes } of changed) {
    for (const { action, field, oldValue, newValue } of changes) {
      await logActivity({
        ticketId: old.id,
        projectId: old.projectId,
        actorId: auth.session.userId,
        action,
        field,
        oldValue,
        newValue,
      });
    }
  }

  for (const { old, now } of changed) {
    const event = {
      projectId: now.projectId,
      ticketId: now.id,
      ticketKey: now.key,
      actorId: auth.session.userId,
      context: {
        statusName: now.status.name,
        statusId: now.statusId,
        priority: now.priority,
        type: now.type,
        title: now.title,
      },
    };
    if (old.statusId !== now.statusId) {
      await runAutomations({ ...event, triggerEvent: "STATUS_CHANGED" });
      if (now.type === "SUBTASK" && now.status.category === "DONE") {
        await runAutomations({ ...event, triggerEvent: "SUBTASK_COMPLETED" });
      }
    }
    if (old.priority !== now.priority) await runAutomations({ ...event, triggerEvent: "PRIORITY_CHANGED" });
  }

  const sprintIds = new Set(changed.flatMap(({ old, now }) => [old.sprintId, now.sprintId]));
  for (const id of sprintIds) await captureSprintSnapshot(id);

  // Sent after the response, so a large selection doesn't keep the user waiting
  after(async () => {
    for (const { old, now, changes } of changed) {
      const newlyAssigned = newAssigneeId && !old.assignees.some((a) => a.userId === newAssigneeId);
      if (newlyAssigned) {
        await createNotification({
          userId: newAssigneeId,
          actorId: auth.session.userId,
          ticketId: now.id,
          ticketKey: now.key,
          type: "ASSIGNED",
          title: `Assigned to ${now.key}`,
          message: `${auth.session.name} assigned you to "${now.title}".`,
          skipSelf: true,
        });
      }
      const moved = old.statusId !== now.statusId;
      await notifyFollowers({
        ticket: now,
        actor: auth.session,
        audience: moved ? "assignees and watchers" : "watchers",
        except: newlyAssigned ? [newAssigneeId] : [],
        type: moved ? "STATUS_CHANGED" : "TICKET_UPDATED",
        title: moved ? `${now.key} moved to ${now.status.name}` : `${now.key} was updated`,
        message: `${auth.session.name} updated "${now.title}": ${changes.map((c) => `${c.field} → ${c.newValue}`).join(", ")}`,
      });
    }

    const moved = changed.filter(({ old, now }) => old.statusId !== now.statusId);
    if (moved.length > 0) {
      await dispatchSlackEvent({
        projectId: moved[0].now.projectId,
        event: "STATUS_CHANGED",
        message: `🔄 ${auth.session.name} moved ${moved.length} ticket${moved.length === 1 ? "" : "s"} to *${moved[0].now.status.name}*: ${moved.map(({ now }) => now.key).join(", ")}`,
      });
    }
  });

  return NextResponse.json({ ok: true, count: changed.length });
}
