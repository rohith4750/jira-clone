import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/lib/auth";
import { updateProjectSchema } from "@/lib/validations";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: {
      OR: [{ key: key.toUpperCase() }, { id: key }],
    },
    include: {
      lead: { select: SAFE_USER_SELECT },
      statuses: { orderBy: { order: "asc" } },
      workflowRules: {
        include: {
          fromStatus: true,
          toStatus: true,
        },
      },
      labels: { orderBy: { name: "asc" } },
      sprints: { orderBy: [{ status: "asc" }, { order: "asc" }, { createdAt: "desc" }] },
      releases: { orderBy: [{ status: "asc" }, { releaseDate: "asc" }] },
      members: {
        include: { user: { select: SAFE_USER_SELECT } },
      },
      automationRules: { orderBy: { createdAt: "desc" } },
      intakeForms: { orderBy: { createdAt: "desc" } },
      slackLogs: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({
    project: {
      ...project,
      slackEvents: (() => {
        try {
          return JSON.parse(project.slackEvents || "[]");
        } catch {
          return [];
        }
      })(),
    },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const body = await req.json();
  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const existing = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
  });
  if (!existing) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const { slackEvents, ...rest } = parsed.data;
  const project = await prisma.project.update({
    where: { id: existing.id },
    data: {
      ...rest,
      ...(slackEvents !== undefined ? { slackEvents: JSON.stringify(slackEvents) } : {}),
    },
    include: {
      lead: { select: SAFE_USER_SELECT },
      statuses: { orderBy: { order: "asc" } },
    },
  });

  return NextResponse.json({ project });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const existing = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
  });
  if (!existing) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  await prisma.project.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
