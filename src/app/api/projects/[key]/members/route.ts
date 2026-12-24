import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { updateProjectMemberSchema } from "@/backend/validations";

/** Gives someone access to this project with a role, or with null, their workspace role. */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;

  const parsed = updateProjectMemberSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid role" }, { status: 400 });
  }
  const { userId, role } = parsed.data;

  if (userId === auth.session.userId) {
    return NextResponse.json({ error: "You cannot change your own role" }, { status: 400 });
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (user.role === "ADMIN") {
    return NextResponse.json({ error: "Workspace admins have full access to every project" }, { status: 400 });
  }

  const member = await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId: project.id, userId } },
    create: { projectId: project.id, userId, role: user.role, roleOverride: role },
    update: { roleOverride: role },
    select: { userId: true, roleOverride: true },
  });
  return NextResponse.json({ member });
}

/** Takes away someone's access to this project. Their tickets and comments stay. */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, leadId: true },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;

  const userId = new URL(req.url).searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });
  if (userId === auth.session.userId) {
    return NextResponse.json({ error: "You cannot remove your own access" }, { status: 400 });
  }
  if (userId === project.leadId) {
    return NextResponse.json({ error: "This person leads the project, so they keep their access" }, { status: 400 });
  }

  await prisma.projectMember.deleteMany({ where: { projectId: project.id, userId } });
  return NextResponse.json({ ok: true });
}
