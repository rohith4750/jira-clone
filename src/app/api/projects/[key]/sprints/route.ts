import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectAccess, denyUnlessProjectRole } from "@/backend/project-access";
import { createSprintSchema } from "@/backend/validations";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectAccess(auth.session, project.id);
  if (denied) return denied;

  const sprints = await prisma.sprint.findMany({
    where: { projectId: project.id },
    include: {
      tickets: {
        where: { type: { not: "SUBTASK" } },
        select: {
          id: true,
          storyPoints: true,
          status: { select: { category: true } },
        },
      },
    },
    orderBy: [{ status: "asc" }, { order: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    sprints: sprints.map((s) => ({
      id: s.id,
      projectId: s.projectId,
      name: s.name,
      goal: s.goal,
      status: s.status,
      order: s.order,
      startDate: s.startDate ? s.startDate.toISOString() : null,
      endDate: s.endDate ? s.endDate.toISOString() : null,
      completedAt: s.completedAt ? s.completedAt.toISOString() : null,
      stats: {
        total: s.tickets.length,
        done: s.tickets.filter((t) => t.status.category === "DONE").length,
        totalPoints: s.tickets.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0),
        completedPoints: s.tickets
          .filter((t) => t.status.category === "DONE")
          .reduce((sum, t) => sum + (t.storyPoints ?? 0), 0),
      },
    })),
  });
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
    include: { sprints: { select: { order: true } } },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = createSprintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid sprint" }, { status: 400 });
  }

  const maxOrder = project.sprints.reduce((m, s) => Math.max(m, s.order), 0);

  const sprint = await prisma.sprint.create({
    data: {
      projectId: project.id,
      name: parsed.data.name.trim(),
      goal: parsed.data.goal,
      order: maxOrder + 1,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
    },
  });

  return NextResponse.json({ sprint }, { status: 201 });
}
