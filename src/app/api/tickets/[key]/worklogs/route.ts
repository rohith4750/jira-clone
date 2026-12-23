import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/lib/auth";
import { logActivity } from "@/lib/ticket-events";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      ticketId: string;
      userId: string;
      minutes: number;
      description: string;
      loggedAt: Date;
      userName: string;
      userColor: string;
    }>
  >(
    `SELECT w."id", w."ticketId", w."userId", w."minutes", w."description", w."loggedAt",
            u."name" as "userName", u."avatarColor" as "userColor"
     FROM "WorkLog" w
     JOIN "User" u ON u."id" = w."userId"
     WHERE w."ticketId" = $1
     ORDER BY w."loggedAt" DESC, w."createdAt" DESC`,
    ticket.id
  );

  const totalMinutes = rows.reduce((sum, r) => sum + Number(r.minutes || 0), 0);
  void SAFE_USER_SELECT;
  return NextResponse.json({ workLogs: rows, totalMinutes });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, key: true, projectId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const body = await req.json();
  const hours = Number(body?.hours || 0);
  const mins = Number(body?.minutes || 0);
  const totalMinutes = Math.round(hours * 60 + mins);
  const description = String(body?.description || "").trim().slice(0, 300);

  if (totalMinutes <= 0 || totalMinutes > 24 * 60 * 30) {
    return NextResponse.json({ error: "Enter a valid duration (> 0 minutes)" }, { status: 400 });
  }

  const id = `wl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await prisma.$executeRawUnsafe(
    `INSERT INTO "WorkLog" ("id", "ticketId", "userId", "minutes", "description", "loggedAt", "createdAt")
     VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
    id,
    ticket.id,
    auth.session.userId,
    totalMinutes,
    description
  );

  await logActivity({
    ticketId: ticket.id,
    projectId: ticket.projectId,
    actorId: auth.session.userId,
    action: "WORKLOG_ADDED",
    field: "timeLogged",
    newValue: `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m${description ? ` — ${description}` : ""}`,
  });

  return NextResponse.json({ ok: true, id, minutes: totalMinutes }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await prisma.$executeRawUnsafe(`DELETE FROM "WorkLog" WHERE "id" = $1`, id);
  return NextResponse.json({ ok: true });
}
