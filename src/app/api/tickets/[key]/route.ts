import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { resolveCustomFields, saveCustomFields } from "@/backend/custom-fields";
import { canAllOpenProjects, denyUnlessProjectAccess, denyUnlessProjectRole, getProjectRole, getVisibleProjectIds, NO_ACCESS_ASSIGNEE } from "@/backend/project-access";
import { formatDuration } from "@/shared/sla";
import { updateTicketSchema } from "@/backend/validations";
import { resolveLabelIds } from "@/backend/ticket-labels";
import { hideIfForeign, TICKET_CARD_INCLUDE, serializeTicketCard } from "@/backend/ticket-queries";
import { moveToSprint, resolvePlacement } from "@/backend/ticket-hierarchy";
import { findBlockedMove } from "@/backend/workflow-rules";
import {
  captureSprintSnapshot,
  createNotification,
  logActivity,
  notifyFollowers,
  runAutomations,
} from "@/backend/ticket-events";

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
              projectId: true,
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
              projectId: true,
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
      customFieldValues: { select: { fieldId: true, value: true } },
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

  const denied = await denyUnlessProjectAccess(auth.session, ticket.projectId);
  if (denied) return denied;

  const visibleIds = await getVisibleProjectIds(auth.session);
  const outgoingLinks = ticket.outgoingLinks.map((l) => ({ ...l, targetTicket: hideIfForeign(l.targetTicket, visibleIds) }));
  const incomingLinks = ticket.incomingLinks.map((l) => ({ ...l, sourceTicket: hideIfForeign(l.sourceTicket, visibleIds) }));
  const activeBlockers = incomingLinks.filter(
    (l) => l.type === "BLOCKS" && l.sourceTicket.status.category !== "DONE"
  );

  return NextResponse.json({
    ticket: {
      ...ticket,
      outgoingLinks,
      incomingLinks,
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
  const auth = await requireApiAuth();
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

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MEMBER");
  if (denied) return denied;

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

    const effectiveAssignee =
      data.assigneeIds !== undefined
        ? data.assigneeIds[0] ?? null
        : data.assigneeId !== undefined
        ? data.assigneeId
        : existing.assigneeId;

    const blocked = await findBlockedMove([
      {
        ticket: existing,
        toStatusId: targetStatus.id,
        assigneeId: effectiveAssignee ?? null,
        comment: data.transitionComment,
        role: (await getProjectRole(auth.session, existing.projectId)) ?? "VIEWER",
      },
    ]);
    if (blocked) {
      return NextResponse.json({ error: blocked.error }, { status: blocked.status });
    }

    newStatus = targetStatus;
  }

  const { labelIds: requestedLabelIds, transitionComment, dueDate, assigneeIds, type, sprintId, epicId, parentId, customFields: requestedFields, ...rest } = data;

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

  const customFields = await resolveCustomFields(existing.projectId, requestedFields ?? {});
  if (!customFields.changes) {
    return NextResponse.json({ error: customFields.error }, { status: 400 });
  }
  const previousValues = new Map(
    (await prisma.customFieldValue.findMany({ where: { ticketId: existing.id } })).map((v) => [v.fieldId, v.value])
  );
  const fieldChanges = customFields.changes.filter((c) => c.value !== (previousValues.get(c.field.id) ?? null));

  const normalizedAssigneeIds =
    assigneeIds !== undefined
      ? Array.from(new Set(assigneeIds.filter(Boolean)))
      : undefined;

  // Someone who lost access may stay on their old tickets, but can't be put on another
  const assigned = new Set([existing.assigneeId, ...existing.assignees.map((a) => a.userId)]);
  const requestedAssignees = normalizedAssigneeIds ?? (data.assigneeId ? [data.assigneeId] : []);
  if (!(await canAllOpenProjects(requestedAssignees.filter((id) => !assigned.has(id)), [existing.projectId]))) {
    return NextResponse.json({ error: NO_ACCESS_ASSIGNEE }, { status: 400 });
  }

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
    await saveCustomFields(tx, existing.id, fieldChanges);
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

  if (data.originalEstimateMins !== undefined && data.originalEstimateMins !== existing.originalEstimateMins) {
    changes.push({
      action: "FIELD_UPDATED",
      field: "originalEstimate",
      oldValue: existing.originalEstimateMins !== null ? formatDuration(existing.originalEstimateMins) : "None",
      newValue: data.originalEstimateMins !== null ? formatDuration(data.originalEstimateMins) : "None",
    });
  }
  const oldDueDate = existing.dueDate?.toISOString().slice(0, 10) ?? "None";
  const newDueDate = updated.dueDate?.toISOString().slice(0, 10) ?? "None";
  if (oldDueDate !== newDueDate) {
    changes.push({ action: "FIELD_UPDATED", field: "dueDate", oldValue: oldDueDate, newValue: newDueDate });
  }
  if (data.description !== undefined && data.description !== existing.description) {
    changes.push({ action: "FIELD_UPDATED", field: "description", oldValue: null, newValue: null });
  }
  for (const { field, value } of fieldChanges) {
    const show = (v: string | null | undefined) => (field.type === "CHECKBOX" ? (v ? "Yes" : "No") : v ?? "None");
    changes.push({
      action: "FIELD_UPDATED",
      field: field.name,
      oldValue: show(previousValues.get(field.id)),
      newValue: show(value),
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

  // The status has its own notification below
  const otherChanges = changes.filter((ch) => ch.action !== "STATUS_CHANGED");
  if (otherChanges.length > 0) {
    await notifyFollowers({
      ticket: existing,
      actor: auth.session,
      audience: "watchers",
      // Newly added assignees were just told
      except: (newAssigneeIds ?? []).filter((id) => !prevAssigneeIds.has(id)),
      type: "TICKET_UPDATED",
      title: `${existing.key} was updated`,
      message: `${auth.session.name} updated "${updated.title}": ${otherChanges
        .map((ch) => (ch.newValue === null ? ch.field : `${ch.field} → ${ch.newValue}`))
        .join(", ")
        .slice(0, 400)}`,
    });
  }

  if (data.statusId && data.statusId !== existing.statusId) {
    await notifyFollowers({
      ticket: existing,
      actor: auth.session,
      audience: "assignees and watchers",
      type: "STATUS_CHANGED",
      title: `${existing.key} moved to ${newStatus.name}`,
      message: `${auth.session.name} moved "${updated.title}" from ${existing.status.name} to ${newStatus.name}.`,
    });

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

  return NextResponse.json({ ticket: serializeTicketCard(updated, await getVisibleProjectIds(auth.session)) });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const existing = await findTicketByKeyOrId(key);
  if (!existing) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MANAGER");
  if (denied) return denied;

  await prisma.ticket.delete({ where: { id: existing.id } });
  if (existing.sprintId) await captureSprintSnapshot(existing.sprintId);
  return NextResponse.json({ ok: true });
}
