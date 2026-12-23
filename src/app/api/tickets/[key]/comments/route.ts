import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/lib/auth";
import { createCommentSchema } from "@/lib/validations";
import { extractMentions } from "@/lib/utils";
import { createNotification, logActivity, runAutomations } from "@/lib/ticket-events";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, key: true, title: true, projectId: true, assigneeId: true, reporterId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const body = await req.json();
  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid comment" }, { status: 400 });
  }

  const mentionTokens = extractMentions(parsed.data.body);

  const comment = await prisma.comment.create({
    data: {
      ticketId: ticket.id,
      authorId: auth.session.userId,
      body: parsed.data.body.trim(),
      mentions: JSON.stringify(mentionTokens),
    },
    include: { author: { select: SAFE_USER_SELECT } },
  });

  await logActivity({
    ticketId: ticket.id,
    projectId: ticket.projectId,
    actorId: auth.session.userId,
    action: "COMMENT_ADDED",
    field: "comment",
    newValue: parsed.data.body.trim().slice(0, 140),
  });

  const notifiedUserIds = new Set<string>();

  // Notify mentioned users
  if (mentionTokens.length > 0) {
    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, name: true, email: true },
    });
    for (const user of users) {
      const firstName = user.name.split(" ")[0].toLowerCase();
      const emailLocal = user.email.split("@")[0].toLowerCase();
      if (mentionTokens.includes(firstName) || mentionTokens.includes(emailLocal)) {
        notifiedUserIds.add(user.id);
        await createNotification({
          userId: user.id,
          actorId: auth.session.userId,
          ticketId: ticket.id,
          ticketKey: ticket.key,
          type: "MENTIONED",
          title: `${auth.session.name} mentioned you in ${ticket.key}`,
          message: parsed.data.body.trim().slice(0, 180),
          skipSelf: true,
        });
      }
    }
  }

  // Notify assignee & reporter if not already notified
  for (const recipientId of [ticket.assigneeId, ticket.reporterId]) {
    if (recipientId && !notifiedUserIds.has(recipientId)) {
      notifiedUserIds.add(recipientId);
      await createNotification({
        userId: recipientId,
        actorId: auth.session.userId,
        ticketId: ticket.id,
        ticketKey: ticket.key,
        type: "COMMENTED",
        title: `New comment on ${ticket.key}`,
        message: `${auth.session.name}: ${parsed.data.body.trim().slice(0, 160)}`,
        skipSelf: true,
      });
    }
  }

  await runAutomations({
    projectId: ticket.projectId,
    triggerEvent: "COMMENT_ADDED",
    ticketId: ticket.id,
    ticketKey: ticket.key,
    actorId: auth.session.userId,
    context: { title: ticket.title },
  });

  return NextResponse.json({ comment }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Comment id required" }, { status: 400 });

  const comment = await prisma.comment.findUnique({ where: { id } });
  if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  if (comment.authorId !== auth.session.userId && auth.session.role !== "ADMIN") {
    return NextResponse.json({ error: "Not authorized to delete this comment" }, { status: 403 });
  }

  await prisma.comment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
