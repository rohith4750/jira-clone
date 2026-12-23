import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { updateSprintSchema } from "@/lib/validations";
import { captureSprintSnapshot, dispatchSlackEvent } from "@/lib/ticket-events";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.sprint.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Sprint not found" }, { status: 404 });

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

  const sprint = await prisma.sprint.update({
    where: { id },
    data: updateData,
  });

  if (parsed.data.status === "ACTIVE" && existing.status !== "ACTIVE") {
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
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  await prisma.ticket.updateMany({ where: { sprintId: id }, data: { sprintId: null } });
  await prisma.sprint.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
