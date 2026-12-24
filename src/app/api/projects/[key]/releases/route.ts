import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectAccess, denyUnlessProjectRole } from "@/backend/project-access";
import { createReleaseSchema } from "@/backend/validations";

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

  const releases = await prisma.release.findMany({
    where: { projectId: project.id },
    include: {
      tickets: {
        include: {
          status: true,
          assignee: {
            select: { id: true, name: true, avatarColor: true, email: true, role: true, title: true, department: true, isActive: true },
          },
        },
        orderBy: { number: "asc" },
      },
    },
    orderBy: [{ status: "asc" }, { releaseDate: "asc" }],
  });

  return NextResponse.json({
    releases: releases.map((r) => {
      const total = r.tickets.length;
      const done = r.tickets.filter((t) => t.status.category === "DONE").length;
      const inProgress = r.tickets.filter((t) => t.status.category === "IN_PROGRESS").length;
      const todo = r.tickets.filter((t) => t.status.category === "TODO").length;
      const points = r.tickets.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
      const completedPoints = r.tickets
        .filter((t) => t.status.category === "DONE")
        .reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);

      return {
        ...r,
        releaseDate: r.releaseDate ? r.releaseDate.toISOString() : null,
        releasedAt: r.releasedAt ? r.releasedAt.toISOString() : null,
        stats: { total, done, inProgress, todo, points, completedPoints },
      };
    }),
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
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = createReleaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid release" }, { status: 400 });
  }

  const release = await prisma.release.create({
    data: {
      projectId: project.id,
      name: parsed.data.name.trim(),
      description: parsed.data.description,
      releaseDate: parsed.data.releaseDate ? new Date(parsed.data.releaseDate) : null,
    },
  });

  return NextResponse.json({ release }, { status: 201 });
}
