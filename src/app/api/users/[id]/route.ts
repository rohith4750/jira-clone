import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { updateUserSchema } from "@/backend/validations";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Prevent admin from deactivating or demoting themselves accidentally
  if (id === auth.session.userId && parsed.data.isActive === false) {
    return NextResponse.json({ error: "You cannot deactivate your own account" }, { status: 400 });
  }
  if (id === auth.session.userId && parsed.data.role && parsed.data.role !== existing.role) {
    return NextResponse.json({ error: "You cannot change your own role" }, { status: 400 });
  }

  if (parsed.data.email && parsed.data.email !== existing.email) {
    const taken = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (taken) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 409 });
    }
  }

  const { projectIds, ...fields } = parsed.data;
  if (projectIds) {
    const wanted = Array.from(new Set(projectIds));
    if ((await prisma.project.count({ where: { id: { in: wanted } } })) !== wanted.length) {
      return NextResponse.json({ error: "One of these projects no longer exists" }, { status: 400 });
    }
    const led = await prisma.project.findFirst({ where: { leadId: id, id: { notIn: wanted } }, select: { name: true } });
    if (led) {
      return NextResponse.json({ error: `${existing.name} leads ${led.name}, so they keep access to it` }, { status: 400 });
    }
  }

  const user = await prisma.$transaction(async (tx) => {
    if (projectIds) {
      // Rows that stay keep the role they were given in that project
      await tx.projectMember.deleteMany({ where: { userId: id, projectId: { notIn: projectIds } } });
      await tx.projectMember.createMany({
        data: projectIds.map((projectId) => ({ projectId, userId: id })),
        skipDuplicates: true,
      });
    }
    return tx.user.update({ where: { id }, data: fields, select: SAFE_USER_SELECT });
  });

  return NextResponse.json({ user });
}

/**
 * Deletes a user permanently, but only one with no history. Tickets, comments
 * and logs must keep their author, so anyone else can only be deactivated.
 */
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (id === auth.session.userId) {
    return NextResponse.json({ error: "Cannot delete your own account" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      name: true,
      _count: {
        select: {
          ledProjects: true,
          reportedTickets: true,
          comments: true,
          attachments: true,
          createdLinks: true,
          activityLogs: true,
        },
      },
    },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const [{ workLogs }] = await prisma.$queryRaw<[{ workLogs: number }]>`
    SELECT COUNT(*)::int AS "workLogs" FROM "WorkLog" WHERE "userId" = ${id}`;
  const { ledProjects, reportedTickets, comments, attachments, createdLinks, activityLogs } = user._count;
  const history = [
    [ledProjects, "project led", "projects led"],
    [reportedTickets, "ticket reported", "tickets reported"],
    [comments, "comment", "comments"],
    [attachments, "attachment", "attachments"],
    [workLogs, "time log", "time logs"],
    [createdLinks, "ticket link", "ticket links"],
    [activityLogs, "history entry", "history entries"],
  ] as const;
  const found = history.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  if (found.length > 0) {
    return NextResponse.json(
      {
        error: `${user.name} can't be deleted because their work is part of the record: ${found.join(", ")}. Deactivate the account to block sign-in and keep that history.`,
      },
      { status: 409 }
    );
  }

  await prisma.user.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
