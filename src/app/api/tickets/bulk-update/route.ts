import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { logActivity } from "@/lib/ticket-events";
import type { TicketPriority } from "@prisma/client";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const body = await req.json();
  const ticketIds: string[] = Array.isArray(body?.ticketIds) ? body.ticketIds.filter(Boolean) : [];
  if (ticketIds.length === 0) {
    return NextResponse.json({ error: "Select at least one ticket" }, { status: 400 });
  }

  const priority = body?.priority as TicketPriority | undefined;
  const statusId = typeof body?.statusId === "string" && body.statusId ? body.statusId : undefined;
  const sprintId =
    body?.sprintId === "backlog"
      ? null
      : typeof body?.sprintId === "string" && body.sprintId
      ? body.sprintId
      : undefined;
  const addAssigneeId =
    typeof body?.addAssigneeId === "string" && body.addAssigneeId ? body.addAssigneeId : undefined;

  const data: Record<string, unknown> = {};
  if (priority) data.priority = priority;
  if (statusId) data.statusId = statusId;
  if (sprintId !== undefined) data.sprintId = sprintId;

  if (Object.keys(data).length > 0) {
    await prisma.ticket.updateMany({
      where: { id: { in: ticketIds } },
      data,
    });
  }

  if (addAssigneeId) {
    for (const tid of ticketIds) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "TicketAssignee" ("ticketId", "userId", "assignedAt") VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
        tid,
        addAssigneeId
      );
    }
  }

  // Record one concise activity entry per ticket updated
  const affected = await prisma.ticket.findMany({
    where: { id: { in: ticketIds } },
    select: { id: true, projectId: true },
  });
  for (const t of affected) {
    await logActivity({
      ticketId: t.id,
      projectId: t.projectId,
      actorId: auth.session.userId,
      action: "FIELD_UPDATED",
      field: "bulk",
      newValue: [
        priority ? `priority=${priority}` : "",
        sprintId !== undefined ? `sprint updated` : "",
        statusId ? `status updated` : "",
        addAssigneeId ? `assignee added` : "",
      ]
        .filter(Boolean)
        .join(", "),
    });
  }

  return NextResponse.json({ ok: true, count: ticketIds.length });
}
