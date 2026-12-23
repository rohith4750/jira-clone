import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { updateReleaseSchema } from "@/backend/validations";
import { dispatchSlackEvent, logActivity } from "@/backend/ticket-events";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.release.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Release not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MANAGER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = updateReleaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const release = await prisma.release.update({
    where: { id },
    data: {
      ...parsed.data,
      ...(parsed.data.releaseDate !== undefined
        ? { releaseDate: parsed.data.releaseDate ? new Date(parsed.data.releaseDate) : null }
        : {}),
      ...(parsed.data.status === "RELEASED" && existing.status !== "RELEASED"
        ? { releasedAt: new Date() }
        : {}),
    },
  });

  if (parsed.data.status === "RELEASED" && existing.status !== "RELEASED") {
    await logActivity({
      projectId: release.projectId,
      actorId: auth.session.userId,
      action: "RELEASE_SHIPPED",
      field: "release",
      newValue: release.name,
    });
    await dispatchSlackEvent({
      projectId: release.projectId,
      event: "RELEASED",
      message: `🎉 Release *${release.name}* has been shipped by ${auth.session.name}! ${release.description}`,
    });
  }

  return NextResponse.json({ release });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.release.findUnique({ where: { id }, select: { projectId: true } });
  if (!existing) return NextResponse.json({ error: "Release not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MANAGER");
  if (denied) return denied;

  await prisma.release.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
