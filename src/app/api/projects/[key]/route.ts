import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { denyUnlessProjectRole, getProjectRole } from "@/backend/project-access";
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
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const myRole = await getProjectRole(auth.session, project.id);
  if (!myRole) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const { githubWebhookSecret, ...safeProject } = project;
  return NextResponse.json({
    project: {
      ...safeProject,
      myRole,
      githubWebhookSecretSet: Boolean(githubWebhookSecret),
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

  // Managers may connect GitHub; the project's own details are for admins
  const { name, description, color, leadId } = parsed.data;
  const editsDetails = [name, description, color, leadId].some((value) => value !== undefined);
  const denied = await denyUnlessProjectRole(auth.session, existing.id, editsDetails ? "ADMIN" : "MANAGER");
  if (denied) return denied;

  const project = await prisma.project.update({
    where: { id: existing.id },
    data: {
      ...parsed.data,
      // Whoever leads a project can open it
      ...(leadId
        ? {
            members: {
              connectOrCreate: {
                where: { projectId_userId: { projectId: existing.id, userId: leadId } },
                create: { userId: leadId },
              },
            },
          }
        : {}),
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

  // Checked in the delete itself, so a ticket created at the same moment is safe too
  const { count } = await prisma.project.deleteMany({ where: { id: existing.id, tickets: { none: {} } } });
  if (count === 0) {
    return NextResponse.json(
      { error: `${existing.name} still has tickets, so it can't be deleted. Delete its tickets first.` },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
