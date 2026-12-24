import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectAccess } from "@/backend/project-access";

const ALLOWED_EMOJIS = new Set(["👍", "✅", "👀", "🚀", "❤️"]);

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

  const rows = await prisma.$queryRawUnsafe<
    Array<{ commentId: string; emoji: string; userId: string }>
  >(
    `SELECT r."commentId", r."emoji", r."userId"
     FROM "CommentReaction" r
     JOIN "Comment" c ON c."id" = r."commentId"
     WHERE c."ticketId" = $1`,
    ticket.id
  );

  return NextResponse.json({ reactions: rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const commentId = String(body?.commentId || "");
  const emoji = String(body?.emoji || "");

  if (!commentId || !ALLOWED_EMOJIS.has(emoji)) {
    return NextResponse.json({ error: "Invalid reaction" }, { status: 400 });
  }

  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { ticket: { select: { projectId: true } } },
  });
  if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  const denied = await denyUnlessProjectAccess(auth.session, comment.ticket.projectId);
  if (denied) return denied;

  const existing = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
    `SELECT "id" FROM "CommentReaction" WHERE "commentId" = $1 AND "userId" = $2 AND "emoji" = $3`,
    commentId,
    auth.session.userId,
    emoji
  );

  let reacted = false;
  if (existing.length > 0) {
    await prisma.$executeRawUnsafe(`DELETE FROM "CommentReaction" WHERE "id" = $1`, existing[0].id);
    reacted = false;
  } else {
    const id = `cr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "CommentReaction" ("id", "commentId", "userId", "emoji", "createdAt")
       VALUES ($1, $2, $3, $4, NOW()) ON CONFLICT DO NOTHING`,
      id,
      commentId,
      auth.session.userId,
      emoji
    );
    reacted = true;
  }

  return NextResponse.json({ ok: true, reacted });
}
