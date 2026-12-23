import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { createStatusSchema, updateStatusSchema } from "@/backend/validations";
import { slugify } from "@/shared/utils";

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

  const statusKey = slugify(parsed.data.name).replace(/-/g, "_") || `status_${Date.now()}`;
  const maxOrder = project.statuses.reduce((m, s) => Math.max(m, s.order), -1);

  const status = await prisma.workflowStatus.create({
    data: {
      projectId: project.id,
      name: parsed.data.name.trim(),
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

  const existing = await prisma.workflowStatus.findUnique({ where: { id: String(statusId) }, select: { projectId: true } });
  if (existing?.projectId !== project.id) return NextResponse.json({ error: "Status not found in this project" }, { status: 404 });

  const parsed = updateStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid status" }, { status: 400 });
  }

  const status = await prisma.workflowStatus.update({
    where: { id: statusId },
    data: parsed.data,
  });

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

  const ticketCount = await prisma.ticket.count({ where: { statusId } });
  if (ticketCount > 0) {
    const target = fallbackId || project.statuses.find((s) => s.id !== statusId)?.id;
    if (!target) return NextResponse.json({ error: "Fallback status required" }, { status: 400 });
    await prisma.ticket.updateMany({ where: { statusId }, data: { statusId: target } });
  }

  await prisma.workflowStatus.delete({ where: { id: statusId } });
  return NextResponse.json({ ok: true });
}
