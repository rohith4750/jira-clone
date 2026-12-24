import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectAccess } from "@/backend/project-access";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, projectId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const denied = await denyUnlessProjectAccess(auth.session, ticket.projectId);
  if (denied) return denied;

  const watchers = await prisma.$queryRawUnsafe<
    Array<{ userId: string; name: string; avatarColor: string }>
  >(
    `SELECT tw."userId", u."name", u."avatarColor"
     FROM "TicketWatcher" tw
     JOIN "User" u ON u."id" = tw."userId"
     WHERE tw."ticketId" = $1
     ORDER BY tw."createdAt" ASC`,
    ticket.id
  );

  return NextResponse.json({
    watchers,
    watching: watchers.some((w) => w.userId === auth.session.userId),
  });
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, projectId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const denied = await denyUnlessProjectAccess(auth.session, ticket.projectId);
  if (denied) return denied;

  const existing = await prisma.$queryRawUnsafe<Array<{ userId: string }>>(
    `SELECT "userId" FROM "TicketWatcher" WHERE "ticketId" = $1 AND "userId" = $2`,
    ticket.id,
    auth.session.userId
  );

  let watching = false;
  if (existing.length > 0) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "TicketWatcher" WHERE "ticketId" = $1 AND "userId" = $2`,
      ticket.id,
      auth.session.userId
    );
    watching = false;
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "TicketWatcher" ("ticketId", "userId", "createdAt") VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
      ticket.id,
      auth.session.userId
    );
    watching = true;
  }

  const watchers = await prisma.$queryRawUnsafe<
    Array<{ userId: string; name: string; avatarColor: string }>
  >(
    `SELECT tw."userId", u."name", u."avatarColor"
     FROM "TicketWatcher" tw
     JOIN "User" u ON u."id" = tw."userId"
     WHERE tw."ticketId" = $1`,
    ticket.id
  );

  return NextResponse.json({ watching, watchers });
}
