import { NextRequest, NextResponse, after } from "next/server";
import prisma from "@/lib/prisma";
import { hasMinRole, requireApiAuth, SAFE_USER_SELECT } from "@/lib/auth";
import { updateTicketSchema } from "@/lib/validations";
import { resolveLabelIds } from "@/lib/ticket-labels";
import { TICKET_CARD_INCLUDE, serializeTicketCard } from "@/lib/ticket-queries";
import { moveToSprint, resolvePlacement } from "@/lib/ticket-hierarchy";
import {
  captureSprintSnapshot,
  createNotification,
  dispatchSlackEvent,
  logActivity,
  runAutomations,
} from "@/lib/ticket-events";

async function findTicketByKeyOrId(keyOrId: string) {
  return prisma.ticket.findFirst({
    where: {
      OR: [{ key: keyOrId.toUpperCase() }, { id: keyOrId }],
    },
  });
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    include: {
      ...TICKET_CARD_INCLUDE,
      subtasks: {
        include: {
          status: true,
          assignee: { select: SAFE_USER_SELECT },
          assignees: {
            include: { user: { select: SAFE_USER_SELECT } },
            orderBy: { assignedAt: "asc" },
          },
          labels: { include: { label: true } },
        },
        orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
      },
      outgoingLinks: {
        include: {
          targetTicket: {
            select: {
              id: true,
              key: true,
              title: true,
              type: true,
              status: true,
              assignee: { select: SAFE_USER_SELECT },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      incomingLinks: {
        include: {
          sourceTicket: {
            select: {
              id: true,
              key: true,
              title: true,
              type: true,
              status: true,
              assignee: { select: SAFE_USER_SELECT },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      comments: {
        include: { author: { select: SAFE_USER_SELECT } },
        orderBy: { createdAt: "asc" },
      },
      attachments: {
        include: { uploader: { select: SAFE_USER_SELECT } },
        orderBy: { createdAt: "desc" },
      },
      githubLinks: {
        orderBy: { createdAt: "desc" },
      },
      activityLogs: {
        include: { actor: { select: SAFE_USER_SELECT } },
        orderBy: { createdAt: "desc" },
        take: 100,
      },
    },
  });

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const activeBlockers = ticket.incomingLinks.filter(
    (l) => l.type === "BLOCKS" && l.sourceTicket.status.category !== "DONE"
  );

  return NextResponse.json({
    ticket: {
      ...ticket,
      dueDate: ticket.dueDate ? ticket.dueDate.toISOString() : null,
      resolvedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      isBlocked: activeBlockers.length > 0,
      blockers: activeBlockers.map((b) => ({
        id: b.sourceTicket.id,
        key: b.sourceTicket.key,
        title: b.sourceTicket.title,
        statusName: b.sourceTicket.status.name,
      })),
      subtaskDoneCount: ticket.subtasks.filter((s) => s.status.category === "DONE").length,
    },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const existing = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    include: {
      status: true,
      assignee: { select: { id: true, name: true } },
      assignees: { include: { user: { select: { id: true, name: true } } } },
      sprint: { select: { id: true, name: true } },
      release: { select: { id: true, name: true } },
      epic: { select: { id: true, key: true, title: true } },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const data = parsed.data;
  let newStatus = existing.status;

  // Enforce custom workflow transition rules when status changes
  if (data.statusId && data.statusId !== existing.statusId) {
    const targetStatus = await prisma.workflowStatus.findUnique({ where: { id: data.statusId } });
    if (!targetStatus || targetStatus.projectId !== existing.projectId) {
      return NextResponse.json({ error: "Invalid target workflow status" }, { status: 400 });
    }

    const rules = await prisma.workflowRule.findMany({
      where: {
        projectId: existing.projectId,
        toStatusId: targetStatus.id,
        OR: [{ fromStatusId: existing.statusId }, { fromStatusId: null }],
      },
    });

    const effectiveAssignee =
      data.assigneeIds !== undefined
        ? data.assigneeIds[0] ?? null
        : data.assigneeId !== undefined
        ? data.assigneeId
        : existing.assigneeId;

    for (const rule of rules) {
      if (rule.requiredRole && !hasMinRole(auth.session.role, rule.requiredRole)) {
        return NextResponse.json(
          {
            error:
              rule.description ||
              `Moving to "${targetStatus.name}" requires ${rule.requiredRole} role.`,
          },
          { status: 403 }
        );
      }
      if (rule.requireAssignee && !effectiveAssignee) {
        return NextResponse.json(
          {
            error:
              rule.description ||
              `Assign someone to this ticket before moving to "${targetStatus.name}".`,
          },
          { status: 400 }
        );
      }
      if (rule.requireComment && !data.transitionComment?.trim()) {
        return NextResponse.json(
          {
            error:
              rule.description ||
              `A transition comment is required to move to "${targetStatus.name}".`,
          },
          { status: 400 }
        );
      }
    }

    newStatus = targetStatus;
  }

  const { labelIds: requestedLabelIds, transitionComment, dueDate, assigneeIds, type, sprintId, epicId, parentId, ...rest } = data;

  const placementChange = { type, sprintId, epicId, parentId };
  const { placement, error: placementError } = Object.values(placementChange).some((v) => v !== undefined)
    ? await resolvePlacement({ projectId: existing.projectId, current: existing, change: placementChange })
    : { placement: undefined, error: undefined };
  if (placementError) {
    return NextResponse.json({ error: placementError }, { status: 400 });
  }

  const labelIds =
    requestedLabelIds !== undefined
      ? await resolveLabelIds(existing.projectId, requestedLabelIds)
      : undefined;
  if (labelIds === null) {
    return NextResponse.json({ error: "One of these labels doesn't belong to this project." }, { status: 400 });
  }

  const normalizedAssigneeIds =
    assigneeIds !== undefined
      ? Array.from(new Set(assigneeIds.filter(Boolean)))
      : undefined;

  const resolvedAt =
    data.statusId && data.statusId !== existing.statusId
      ? newStatus.category === "DONE"
        ? new Date()
        : null
      : existing.resolvedAt;

  const updated = await prisma.$transaction(async (tx) => {
    if (placement && placement.sprintId !== existing.sprintId) {
      await moveToSprint(tx, [existing.id], placement.sprintId);
    }
    return tx.ticket.update({
      where: { id: existing.id },
      data: {
        ...rest,
        ...placement,
        ...(normalizedAssigneeIds !== undefined
          ? {
              assigneeId: normalizedAssigneeIds[0] ?? null,
              assignees: {
                deleteMany: {},
                create: normalizedAssigneeIds.map((userId) => ({ userId })),
              },
            }
          : data.assigneeId !== undefined
          ? {
              assignees: {
                deleteMany: {},
                ...(data.assigneeId ? { create: [{ userId: data.assigneeId }] } : {}),
              },
            }
          : {}),
        ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
        resolvedAt,
        ...(labelIds !== undefined
          ? {
              labels: {
                deleteMany: {},
                create: labelIds.map((labelId) => ({ labelId })),
              },
            }
          : {}),
      },
      include: TICKET_CARD_INCLUDE,
    });
  });

  if (transitionComment?.trim()) {
    await prisma.comment.create({
      data: {
        ticketId: existing.id,
        authorId: auth.session.userId,
        body: transitionComment.trim(),
      },
    });
  }

  // Record crisp audit trail entries
  const changes: Array<{ field: string; oldValue: string | null; newValue: string | null; action: string }> = [];

  if (data.statusId && data.statusId !== existing.statusId) {
    changes.push({
      action: "STATUS_CHANGED",
      field: "status",
      oldValue: existing.status.name,
      newValue: newStatus.name,
    });
  }
  if (data.priority && data.priority !== existing.priority) {
    changes.push({
      action: "FIELD_UPDATED",
      field: "priority",
      oldValue: existing.priority,
      newValue: data.priority,
    });
  }
  if (data.type && data.type !== existing.type) {
    changes.push({
      action: "FIELD_UPDATED",
      field: "type",
      oldValue: existing.type,
      newValue: data.type,
    });
  }
  const prevAssigneeIds = new Set(
    existing.assignees.length > 0
      ? existing.assignees.map((a) => a.userId)
      : existing.assigneeId
      ? [existing.assigneeId]
      : []
  );
  const newAssigneeIds =
    normalizedAssigneeIds !== undefined
      ? normalizedAssigneeIds
      : data.assigneeId !== undefined
      ? data.assigneeId
        ? [data.assigneeId]
        : []
      : null;

  if (newAssigneeIds !== null) {
    const prevNames =
      existing.assignees.length > 0
        ? existing.assignees.map((a) => a.user.name).join(", ")
        : existing.assignee?.name ?? "Unassigned";
    const nextNames =
      updated.assignees.length > 0
        ? updated.assignees.map((a) => a.user.name).join(", ")
        : updated.assignee?.name ?? "Unassigned";
    if (prevNames !== nextNames) {
      changes.push({
        action: "ASSIGNEE_CHANGED",
        field: "assignees",
        oldValue: prevNames,
        newValue: nextNames,
      });
    }
  }
  if (updated.sprintId !== existing.sprintId) {
    changes.push({
      action: "SPRINT_CHANGED",
      field: "sprint",
      oldValue: existing.sprint?.name ?? "Backlog",
      newValue: updated.sprint?.name ?? "Backlog",
    });
  }
  if (data.releaseId !== undefined && data.releaseId !== existing.releaseId) {
    changes.push({
      action: "RELEASE_CHANGED",
      field: "release",
      oldValue: existing.release?.name ?? "None",
      newValue: updated.release?.name ?? "None",
    });
  }
  if (data.storyPoints !== undefined && data.storyPoints !== existing.storyPoints) {
    changes.push({
      action: "FIELD_UPDATED",
      field: "storyPoints",
      oldValue: existing.storyPoints !== null ? String(existing.storyPoints) : "None",
      newValue: data.storyPoints !== null ? String(data.storyPoints) : "None",
    });
  }
  if (data.title && data.title !== existing.title) {
    changes.push({
      action: "FIELD_UPDATED",
      field: "title",
      oldValue: existing.title,
      newValue: data.title,
    });
  }

  for (const ch of changes) {
    await logActivity({
      ticketId: existing.id,
      projectId: existing.projectId,
      actorId: auth.session.userId,
      action: ch.action,
      field: ch.field,
      oldValue: ch.oldValue,
      newValue: ch.newValue,
    });
  }

  // Notifications & Integrations
  // Notify every newly added assignee
  if (newAssigneeIds !== null) {
    for (const uid of newAssigneeIds) {
      if (!prevAssigneeIds.has(uid)) {
        await createNotification({
          userId: uid,
          actorId: auth.session.userId,
          ticketId: existing.id,
          ticketKey: existing.key,
          type: "ASSIGNED",
          title: `Assigned to ${existing.key}`,
          message: `${auth.session.name} assigned you to "${updated.title}".`,
          skipSelf: true,
        });
      }
    }
  }

  if (data.statusId && data.statusId !== existing.statusId) {
    const statusRecipients = new Set<string>(
      updated.assignees.length > 0
        ? updated.assignees.map((a) => a.userId)
        : updated.assigneeId
        ? [updated.assigneeId]
        : []
    );
    for (const uid of statusRecipients) {
      await createNotification({
        userId: uid,
        actorId: auth.session.userId,
        ticketId: existing.id,
        ticketKey: existing.key,
        type: "STATUS_CHANGED",
        title: `${existing.key} moved to ${newStatus.name}`,
        message: `${auth.session.name} moved "${updated.title}" from ${existing.status.name} to ${newStatus.name}.`,
        skipSelf: true,
      });
    }

    // Sent after the response, so saving doesn't wait on Slack
    after(() =>
      dispatchSlackEvent({
        projectId: existing.projectId,
        event: "STATUS_CHANGED",
        ticketId: existing.id,
        message: `🔄 *${existing.key}* moved from *${existing.status.name}* → *${newStatus.name}* by ${auth.session.name} (${updated.title})`,
      })
    );

    await runAutomations({
      projectId: existing.projectId,
      triggerEvent: "STATUS_CHANGED",
      ticketId: existing.id,
      ticketKey: existing.key,
      actorId: auth.session.userId,
      context: {
        statusName: newStatus.name,
        statusId: newStatus.id,
        priority: updated.priority,
        type: updated.type,
        title: updated.title,
      },
    });

    if (existing.type === "SUBTASK" && newStatus.category === "DONE") {
      await runAutomations({
        projectId: existing.projectId,
        triggerEvent: "SUBTASK_COMPLETED",
        ticketId: existing.id,
        ticketKey: existing.key,
        actorId: auth.session.userId,
        context: {
          statusName: newStatus.name,
          statusId: newStatus.id,
          priority: updated.priority,
          type: updated.type,
          title: updated.title,
        },
      });
    }
  }

  if (data.priority && data.priority !== existing.priority) {
    await runAutomations({
      projectId: existing.projectId,
      triggerEvent: "PRIORITY_CHANGED",
      ticketId: existing.id,
      ticketKey: existing.key,
      actorId: auth.session.userId,
      context: {
        priority: data.priority,
        statusName: newStatus.name,
        title: updated.title,
      },
    });
  }

  // Update burndown snapshots for affected sprints
  if (existing.sprintId) await captureSprintSnapshot(existing.sprintId);
  if (updated.sprintId && updated.sprintId !== existing.sprintId) {
    await captureSprintSnapshot(updated.sprintId);
  }

  return NextResponse.json({ ticket: serializeTicketCard(updated) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const existing = await findTicketByKeyOrId(key);
  if (!existing) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  await prisma.ticket.delete({ where: { id: existing.id } });
  if (existing.sprintId) await captureSprintSnapshot(existing.sprintId);
  return NextResponse.json({ ok: true });
}
