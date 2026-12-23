import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { completeSprintSchema } from "@/backend/validations";
import { captureSprintSnapshot, dispatchSlackEvent, logActivity } from "@/backend/ticket-events";
import { moveToSprint } from "@/backend/ticket-hierarchy";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const sprint = await prisma.sprint.findUnique({
    where: { id },
    include: {
      // Subtasks follow their parent, so only the parents are counted and moved
      tickets: {
        where: { type: { not: "SUBTASK" } },
        include: { status: { select: { category: true } } },
      },
    },
  });
  if (!sprint) return NextResponse.json({ error: "Sprint not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, sprint.projectId, "MANAGER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = completeSprintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const unfinished = sprint.tickets.filter((t) => t.status.category !== "DONE");
  const unfinishedIds = unfinished.map((t) => t.id);

  // Capture final snapshot before moving unfinished tickets out
  await captureSprintSnapshot(sprint.id);

  let destinationSprintId: string | null = null;
  let destinationLabel = "Backlog";

  if (parsed.data.moveTo === "NEXT_SPRINT" && parsed.data.targetSprintId) {
    const target = await prisma.sprint.findUnique({ where: { id: parsed.data.targetSprintId } });
    if (target && target.projectId === sprint.projectId) {
      destinationSprintId = target.id;
      destinationLabel = target.name;
    }
  } else if (parsed.data.moveTo === "NEW_SPRINT") {
    const newSprint = await prisma.sprint.create({
      data: {
        projectId: sprint.projectId,
        name: parsed.data.newSprintName?.trim() || `${sprint.name} (Rollover)`,
        order: sprint.order + 1,
        status: "PLANNED",
      },
    });
    destinationSprintId = newSprint.id;
    destinationLabel = newSprint.name;
  }

  await prisma.$transaction(async (tx) => {
    await moveToSprint(tx, unfinishedIds, destinationSprintId);
    await tx.sprint.update({
      where: { id: sprint.id },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });
  });

  await logActivity({
    projectId: sprint.projectId,
    actorId: auth.session.userId,
    action: "SPRINT_COMPLETED",
    field: "sprint",
    oldValue: sprint.name,
    newValue: `${unfinishedIds.length} unfinished moved to ${destinationLabel}`,
  });

  await dispatchSlackEvent({
    projectId: sprint.projectId,
    event: "STATUS_CHANGED",
    message: `🏁 Sprint *${sprint.name}* completed! ${sprint.tickets.length - unfinishedIds.length} tickets done, ${unfinishedIds.length} moved to *${destinationLabel}*.`,
  });

  return NextResponse.json({
    ok: true,
    completedCount: sprint.tickets.length - unfinishedIds.length,
    movedCount: unfinishedIds.length,
    movedTo: destinationLabel,
  });
}
