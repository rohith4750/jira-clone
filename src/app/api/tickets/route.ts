import { NextRequest, NextResponse } from "next/server";
import { Prisma, TicketPriority, TicketType } from "@prisma/client";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { resolveCustomFields, saveCustomFields } from "@/backend/custom-fields";
import { canAllOpenProjects, denyUnlessProjectRole, getVisibleProjectIds, NO_ACCESS_ASSIGNEE, visibleProjects } from "@/backend/project-access";
import { createTicketSchema } from "@/backend/validations";
import { resolveLabelIds } from "@/backend/ticket-labels";
import { TICKET_CARD_INCLUDE, serializeTicketCard } from "@/backend/ticket-queries";
import { resolvePlacement } from "@/backend/ticket-hierarchy";
import {
  captureSprintSnapshot,
  createNotification,
  logActivity,
  runAutomations,
} from "@/backend/ticket-events";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const projectKey = searchParams.get("projectKey");
  const projectId = searchParams.get("projectId");
  const sprintId = searchParams.get("sprintId");
  const statusId = searchParams.get("statusId");
  const assigneeId = searchParams.get("assigneeId");
  const type = searchParams.get("type") as TicketType | null;
  const priority = searchParams.get("priority") as TicketPriority | null;
  const epicId = searchParams.get("epicId");
  const releaseId = searchParams.get("releaseId");
  const labelId = searchParams.get("labelId");
  const q = searchParams.get("q")?.trim();
  const blockedOnly = searchParams.get("blocked") === "true";
  const includeSubtasks = searchParams.get("includeSubtasks") === "true";
  const mineOnly = searchParams.get("mine") === "true";
  const unassignedOnly = searchParams.get("unassigned") === "true";
  const openOnly = searchParams.get("open") === "true";
  const dueFrom = searchParams.get("dueFrom");
  const dueTo = searchParams.get("dueTo");
  if ([dueFrom, dueTo].some((d) => d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))))) {
    return NextResponse.json({ error: "dueFrom and dueTo must be dates like 2026-01-31" }, { status: 400 });
  }
  const limit = Math.min(Number(searchParams.get("limit") || 200), 500);

  const where: Prisma.TicketWhereInput = {};
  // Each filter with alternatives adds its own entry, so filters combine instead of replacing each other
  const and: Prisma.TicketWhereInput[] = [{ project: visibleProjects(auth.session) }];
  where.AND = and;

  if (projectId) where.projectId = projectId;
  if (projectKey) {
    where.project = { key: projectKey.toUpperCase() };
  }
  if (sprintId === "backlog") {
    where.sprintId = null;
  } else if (sprintId && sprintId !== "all") {
    where.sprintId = sprintId;
  }
  if (statusId && statusId !== "all") where.statusId = statusId;
  if (mineOnly) {
    and.push({
      OR: [
        { assignees: { some: { userId: auth.session.userId } } },
        { assigneeId: auth.session.userId },
      ],
    });
  } else if (unassignedOnly) {
    and.push({ assigneeId: null }, { assignees: { none: {} } });
  } else if (assigneeId && assigneeId !== "all") {
    and.push({ OR: [{ assignees: { some: { userId: assigneeId } } }, { assigneeId }] });
  }
  if (type) where.type = type;
  else if (!includeSubtasks && !q && !epicId && !releaseId) {
    // By default keep board/backlog clean unless explicitly searching or asking for subtasks
    where.type = { not: "SUBTASK" };
  }
  if (priority) where.priority = priority;
  if (epicId && epicId !== "all") where.epicId = epicId;
  if (releaseId && releaseId !== "all") where.releaseId = releaseId;
  if (labelId && labelId !== "all") {
    where.labels = { some: { labelId } };
  }
  if (dueFrom || dueTo) {
    where.dueDate = {
      ...(dueFrom ? { gte: new Date(`${dueFrom}T00:00:00.000Z`) } : {}),
      ...(dueTo ? { lte: new Date(`${dueTo}T23:59:59.999Z`) } : {}),
    };
  }
  if (openOnly) {
    where.status = { category: { not: "DONE" } };
  }
  if (q) {
    and.push({
      OR: [
        { key: { contains: q, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { comments: { some: { body: { contains: q, mode: "insensitive" } } } },
        { customFieldValues: { some: { value: { contains: q, mode: "insensitive" }, field: { type: { not: "CHECKBOX" } } } } },
      ],
    });
  }

  const [visibleIds, rawTickets] = await Promise.all([
    getVisibleProjectIds(auth.session),
    prisma.ticket.findMany({
      where,
      include: TICKET_CARD_INCLUDE,
      orderBy: [{ rank: "asc" }, { createdAt: "desc" }],
      take: limit,
    }),
  ]);

  let tickets = rawTickets.map((t) => serializeTicketCard(t, visibleIds));
  if (blockedOnly) {
    tickets = tickets.filter((t) => t.isBlocked);
  }

  return NextResponse.json({ tickets });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid ticket data" }, { status: 400 });
  }

  const data = parsed.data;
  const project = await prisma.project.findFirst({
    where: { OR: [{ id: data.projectId }, { key: data.projectId.toUpperCase() }] },
    include: { statuses: { orderBy: { order: "asc" } } },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MEMBER");
  if (denied) return denied;

  const { placement, error: placementError } = await resolvePlacement({
    projectId: project.id,
    change: { type: data.type, sprintId: data.sprintId, epicId: data.epicId, parentId: data.parentId },
  });
  if (!placement) {
    return NextResponse.json({ error: placementError }, { status: 400 });
  }

  const labelIds = await resolveLabelIds(project.id, data.labelIds ?? []);
  if (!labelIds) {
    return NextResponse.json({ error: "One of these labels doesn't belong to this project." }, { status: 400 });
  }

  const statusId =
    data.statusId ||
    project.statuses.find((s) => s.isDefault)?.id ||
    project.statuses[0]?.id;

  if (!statusId) {
    return NextResponse.json({ error: "Project has no workflow statuses configured" }, { status: 400 });
  }

  const targetStatus = project.statuses.find((s) => s.id === statusId);
  if (!targetStatus) {
    return NextResponse.json({ error: "Status not found in this project" }, { status: 400 });
  }

  const customFields = await resolveCustomFields(project.id, data.customFields ?? {});
  if (!customFields.changes) {
    return NextResponse.json({ error: customFields.error }, { status: 400 });
  }

  const assigneeIds = Array.from(
    new Set(
      data.assigneeIds !== undefined
        ? data.assigneeIds.filter(Boolean)
        : data.assigneeId
        ? [data.assigneeId]
        : []
    )
  );
  if (!(await canAllOpenProjects(assigneeIds, [project.id]))) {
    return NextResponse.json({ error: NO_ACCESS_ASSIGNEE }, { status: 400 });
  }
  const primaryAssigneeId = assigneeIds[0] ?? null;

  // Atomically bump project sequence number for unique key generation (e.g. PYT-23)
  const created = await prisma.$transaction(async (tx) => {
    const updatedProject = await tx.project.update({
      where: { id: project.id },
      data: { ticketSeq: { increment: 1 } },
      select: { ticketSeq: true, key: true },
    });

    const number = updatedProject.ticketSeq;
    const key = `${updatedProject.key}-${number}`;

    const maxRank = await tx.ticket.aggregate({
      where: { projectId: project.id, statusId },
      _max: { rank: true },
    });

    const ticket = await tx.ticket.create({
      data: {
        number,
        key,
        projectId: project.id,
        title: data.title.trim(),
        description: data.description,
        ...placement,
        priority: data.priority,
        statusId,
        releaseId: data.releaseId ?? null,
        assigneeId: primaryAssigneeId,
        reporterId: auth.session.userId,
        storyPoints: data.storyPoints ?? null,
        originalEstimateMins: data.originalEstimateMins ?? null,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        rank: (maxRank._max.rank ?? 0) + 1,
        resolvedAt: targetStatus.category === "DONE" ? new Date() : null,
        ...(assigneeIds.length > 0
          ? {
              assignees: {
                create: assigneeIds.map((userId) => ({ userId })),
              },
            }
          : {}),
        ...(labelIds.length > 0
          ? {
              labels: {
                create: labelIds.map((labelId) => ({ labelId })),
              },
            }
          : {}),
      },
      include: TICKET_CARD_INCLUDE,
    });
    await saveCustomFields(tx, ticket.id, customFields.changes);
    return ticket;
  });

  await logActivity({
    ticketId: created.id,
    projectId: project.id,
    actorId: auth.session.userId,
    action: "TICKET_CREATED",
    field: "status",
    newValue: created.status.name,
  });

  for (const uid of assigneeIds) {
    await createNotification({
      userId: uid,
      actorId: auth.session.userId,
      ticketId: created.id,
      ticketKey: created.key,
      type: "ASSIGNED",
      title: `Assigned to ${created.key}`,
      message: `${auth.session.name} assigned you to "${created.title}".`,
      skipSelf: true,
    });
  }

  await runAutomations({
    projectId: project.id,
    triggerEvent: "TICKET_CREATED",
    ticketId: created.id,
    ticketKey: created.key,
    actorId: auth.session.userId,
    context: {
      statusName: created.status.name,
      statusId: created.statusId,
      priority: created.priority,
      type: created.type,
      title: created.title,
    },
  });

  if (created.sprintId) {
    await captureSprintSnapshot(created.sprintId);
  }

  return NextResponse.json({ ticket: serializeTicketCard(created, await getVisibleProjectIds(auth.session)) }, { status: 201 });
}
