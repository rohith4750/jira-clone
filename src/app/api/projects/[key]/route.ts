import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { denyUnlessProjectRole, getProjectRole } from "@/backend/project-access";
import { roleAtLeast } from "@/shared/roles";
import { updateProjectSchema } from "@/backend/validations";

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
      customFields: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] },
      slackLogs: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const myRole = await getProjectRole(auth.session, project.id);
  const { githubWebhookSecret, ...safeProject } = project;
  return NextResponse.json({
    project: {
      ...safeProject,
      myRole,
      // Anyone with this address can post to the Slack channel
      slackWebhookUrl: roleAtLeast(myRole, "MANAGER") ? project.slackWebhookUrl : null,
      githubWebhookSecretSet: Boolean(githubWebhookSecret),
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
  const auth = await requireApiAuth();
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

  const denied = await denyUnlessProjectRole(auth.session, existing.id, "MANAGER");
  if (denied) return denied;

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

  const { githubWebhookSecret, ...safeProject } = project;
  return NextResponse.json({
    project: { ...safeProject, githubWebhookSecretSet: Boolean(githubWebhookSecret) },
  });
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
