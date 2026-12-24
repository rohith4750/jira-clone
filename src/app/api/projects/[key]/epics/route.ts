import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { denyUnlessProjectAccess } from "@/backend/project-access";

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

  const epics = await prisma.ticket.findMany({
    where: { projectId: project.id, type: "EPIC" },
    include: {
      status: true,
      assignee: { select: SAFE_USER_SELECT },
      release: { select: { id: true, name: true, status: true } },
      epicKids: {
        where: { type: { not: "SUBTASK" } },
        include: {
          status: true,
          assignee: { select: SAFE_USER_SELECT },
          sprint: { select: { id: true, name: true, status: true } },
          subtasks: {
            include: {
              status: true,
              assignee: { select: SAFE_USER_SELECT },
            },
            orderBy: { number: "asc" },
          },
        },
        orderBy: { number: "asc" },
      },
    },
    orderBy: { number: "asc" },
  });

  const result = epics.map((epic) => {
    const children = epic.epicKids;
    const totalStories = children.length;
    const doneStories = children.filter((c) => c.status.category === "DONE").length;
    const totalPoints = children.reduce((sum, c) => sum + (c.storyPoints ?? 0), 0);
    const donePoints = children
      .filter((c) => c.status.category === "DONE")
      .reduce((sum, c) => sum + (c.storyPoints ?? 0), 0);
    const progressPct = totalStories > 0 ? Math.round((doneStories / totalStories) * 100) : 0;

    return {
      ...epic,
      stats: { totalStories, doneStories, totalPoints, donePoints, progressPct },
    };
  });

  return NextResponse.json({ epics: result });
}
