import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { updateSprintSchema } from "@/backend/validations";
import { captureSprintSnapshot, dispatchSlackEvent } from "@/backend/ticket-events";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.sprint.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Sprint not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MANAGER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = updateSprintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid sprint update" }, { status: 400 });
  }

  // Ensure starting a sprint sets default dates if missing
  const updateData: Record<string, unknown> = {
    ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
    ...(parsed.data.goal !== undefined ? { goal: parsed.data.goal } : {}),
    ...(parsed.data.startDate !== undefined
      ? { startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null }
      : {}),
    ...(parsed.data.endDate !== undefined
      ? { endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null }
      : {}),
    ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
  };

  if (parsed.data.status === "ACTIVE" && existing.status !== "ACTIVE") {
    if (!updateData.startDate && !existing.startDate) {
      updateData.startDate = new Date();
    }
    if (!updateData.endDate && !existing.endDate) {
      const twoWeeks = new Date();
      twoWeeks.setDate(twoWeeks.getDate() + 14);
      updateData.endDate = twoWeeks;
    }
  }

  const starting = parsed.data.status === "ACTIVE" && existing.status !== "ACTIVE";
  const { sprint, running } = await prisma.$transaction(async (tx) => {
    if (starting) {
      // Locks the project, so two sprints started at the same moment can't both pass the check
      await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${existing.projectId} FOR UPDATE`;
      const running = await tx.sprint.findFirst({
        where: { projectId: existing.projectId, status: "ACTIVE", id: { not: id } },
        select: { name: true },
      });
      if (running) return { sprint: null, running };
    }
    return { sprint: await tx.sprint.update({ where: { id }, data: updateData }), running: null };
  });
  if (!sprint) {
    return NextResponse.json(
      { error: `${running.name} is still active. Complete it before starting another sprint.` },
      { status: 409 }
    );
  }

  if (starting) {
    await captureSprintSnapshot(sprint.id);
    await dispatchSlackEvent({
      projectId: sprint.projectId,
      event: "STATUS_CHANGED",
      message: `🚀 Sprint *${sprint.name}* started by ${auth.session.name}! Goal: ${sprint.goal || "Deliver sprint commitments"}`,
    });
  }

  return NextResponse.json({ sprint });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.sprint.findUnique({ where: { id }, select: { projectId: true } });
  if (!existing) return NextResponse.json({ error: "Sprint not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MANAGER");
  if (denied) return denied;

  await prisma.ticket.updateMany({ where: { sprintId: id }, data: { sprintId: null } });
  await prisma.sprint.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
