import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole, getProjectRoles } from "@/backend/project-access";
import { findBlockedMove } from "@/backend/workflow-rules";

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const updates: Array<{ id: string; rank: number; statusId?: string }> = Array.isArray(body?.updates) ? body.updates : [];

  if (updates.length === 0) {
    return NextResponse.json({ error: "updates array required" }, { status: 400 });
  }

  const tickets = await prisma.ticket.findMany({
    where: { id: { in: updates.map((u) => u.id) } },
    select: { id: true, key: true, projectId: true, statusId: true, assigneeId: true },
  });
  const projectIds = tickets.map((t) => t.projectId);
  const denied = await denyUnlessProjectRole(auth.session, projectIds, "MEMBER");
  if (denied) return denied;

  const statusUpdates = updates.filter((u) => u.statusId !== undefined);
  if (statusUpdates.length > 0) {
    const roles = await getProjectRoles(auth.session, projectIds);
    const blocked = await findBlockedMove(
      statusUpdates.flatMap((u) => {
        const ticket = tickets.find((t) => t.id === u.id);
        if (!ticket) return [];
        const role = roles.get(ticket.projectId) ?? auth.session.role;
        return [{ ticket, toStatusId: String(u.statusId), assigneeId: ticket.assigneeId, role }];
      })
    );
    if (blocked) {
      return NextResponse.json({ error: `${blocked.ticketKey}: ${blocked.error}` }, { status: blocked.status });
    }
  }

  await prisma.$transaction(
    updates.map((u) => {
      return prisma.ticket.update({
        where: { id: u.id },
        data: {
          rank: Number(u.rank),
          ...(u.statusId !== undefined ? { statusId: u.statusId } : {}),
        },
      });
    })
  );

  return NextResponse.json({ ok: true });
}
