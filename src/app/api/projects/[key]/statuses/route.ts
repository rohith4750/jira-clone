import { NextRequest, NextResponse } from "next/server";
import type { Prisma, WorkflowStatus } from "@prisma/client";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { captureSprintSnapshot } from "@/backend/ticket-events";
import { createStatusSchema, updateStatusSchema } from "@/backend/validations";
import { slugify } from "@/shared/utils";

/** People and automations tell columns apart by their name */
const nameTaken = (statuses: WorkflowStatus[], name: string) =>
  statuses.some((s) => s.name.toLowerCase() === name.toLowerCase());

const ONLY_DONE_ERROR = "This is the only Done column. Tickets need one to be finished.";
function isOnlyDone(statuses: WorkflowStatus[], id: string) {
  const done = statuses.filter((s) => s.category === "DONE");
  return done.length === 1 && done[0].id === id;
}

/** A ticket has a finish date only while it is in a Done column */
const setFinishDates = (tx: Prisma.TransactionClient, statusId: string, isDone: boolean) =>
  tx.ticket.updateMany({
    where: { statusId, resolvedAt: isDone ? null : { not: null } },
    data: { resolvedAt: isDone ? new Date() : null },
  });

async function refreshBurndown(projectId: string) {
  const sprint = await prisma.sprint.findFirst({ where: { projectId, status: "ACTIVE" }, select: { id: true } });
  await captureSprintSnapshot(sprint?.id);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    include: { statuses: { orderBy: { order: "asc" } } },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = createStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid status" }, { status: 400 });
  }
  if (nameTaken(project.statuses, parsed.data.name)) {
    return NextResponse.json({ error: `There is already a column called ${parsed.data.name}` }, { status: 409 });
  }

  const statusKey = slugify(parsed.data.name).replace(/-/g, "_") || `status_${Date.now()}`;
  const maxOrder = project.statuses.reduce((m, s) => Math.max(m, s.order), -1);

  const status = await prisma.workflowStatus.create({
    data: {
      projectId: project.id,
      name: parsed.data.name,
      key: `${statusKey}_${Date.now().toString().slice(-3)}`,
      category: parsed.data.category,
      color: parsed.data.color,
      wipLimit: parsed.data.wipLimit ?? null,
      order: maxOrder + 1,
    },
  });

  return NextResponse.json({ status }, { status: 201 });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    include: { statuses: true },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;

  const body = await req.json();

  // Batch reorder support
  if (Array.isArray(body?.orderedIds)) {
    const known = await prisma.workflowStatus.count({ where: { projectId: project.id, id: { in: body.orderedIds } } });
    if (known !== body.orderedIds.length) return NextResponse.json({ error: "Status not found in this project" }, { status: 400 });
    await prisma.$transaction(
      body.orderedIds.map((statusId: string, index: number) =>
        prisma.workflowStatus.update({
          where: { id: statusId },
          data: { order: index },
        })
      )
    );
    const statuses = await prisma.workflowStatus.findMany({
      where: { projectId: project.id },
      orderBy: { order: "asc" },
    });
    return NextResponse.json({ statuses });
  }

  const statusId = body?.id;
  if (!statusId) return NextResponse.json({ error: "Status id required" }, { status: 400 });

  const existing = project.statuses.find((s) => s.id === statusId);
  if (!existing) return NextResponse.json({ error: "Status not found in this project" }, { status: 404 });

  const parsed = updateStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid status" }, { status: 400 });
  }

  const { name = existing.name, category = existing.category } = parsed.data;
  const isRenamed = name !== existing.name;
  if (isRenamed && nameTaken(project.statuses.filter((s) => s !== existing), name)) {
    return NextResponse.json({ error: `There is already a column called ${name}` }, { status: 409 });
  }
  const isDone = category === "DONE";
  const doneChanged = isDone !== (existing.category === "DONE");
  if (doneChanged && isOnlyDone(project.statuses, existing.id)) {
    return NextResponse.json({ error: ONLY_DONE_ERROR }, { status: 400 });
  }

  const status = await prisma.$transaction(async (tx) => {
    if (isRenamed) {
      // Automations find a column by its name, so they get the new one too
      const oldName = { equals: existing.name, mode: "insensitive" as const };
      await tx.automationRule.updateMany({
        where: { projectId: project.id, conditionField: "status", conditionValue: oldName },
        data: { conditionValue: name },
      });
      await tx.automationRule.updateMany({
        where: { projectId: project.id, actionType: "MOVE_PARENT_TO_STATUS", actionValue: oldName },
        data: { actionValue: name },
      });
    }
    if (doneChanged) await setFinishDates(tx, existing.id, isDone);
    return tx.workflowStatus.update({ where: { id: existing.id }, data: parsed.data });
  });
  if (doneChanged) await refreshBurndown(project.id);

  return NextResponse.json({ status });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const { searchParams } = new URL(req.url);
  const statusId = searchParams.get("id");
  const fallbackId = searchParams.get("fallbackId");

  if (!statusId) return NextResponse.json({ error: "Status id required" }, { status: 400 });

  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    include: { statuses: { orderBy: { order: "asc" } } },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;
  if ([statusId, fallbackId].some((id) => id && !project.statuses.some((s) => s.id === id))) {
    return NextResponse.json({ error: "Status not found in this project" }, { status: 404 });
  }
  if (project.statuses.length <= 2) {
    return NextResponse.json({ error: "A workflow must have at least 2 statuses" }, { status: 400 });
  }
  if (isOnlyDone(project.statuses, statusId)) {
    return NextResponse.json({ error: ONLY_DONE_ERROR }, { status: 400 });
  }

  const others = project.statuses.filter((s) => s.id !== statusId);
  const target = fallbackId ? others.find((s) => s.id === fallbackId) : others[0];
  if (!target) return NextResponse.json({ error: "Choose another column for its tickets" }, { status: 400 });

  const moved = await prisma.$transaction(async (tx) => {
    await setFinishDates(tx, statusId, target.category === "DONE");
    const { count } = await tx.ticket.updateMany({ where: { statusId }, data: { statusId: target.id } });
    await tx.workflowStatus.delete({ where: { id: statusId } });
    return count;
  });
  if (moved > 0) await refreshBurndown(project.id);
  return NextResponse.json({ ok: true });
}
