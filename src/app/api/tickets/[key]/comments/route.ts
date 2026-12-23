import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { createCommentSchema } from "@/backend/validations";
import { extractMentions } from "@/shared/utils";
import { createNotification, logActivity, notifyFollowers, runAutomations } from "@/backend/ticket-events";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, key: true, title: true, projectId: true, assigneeId: true, reporterId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, ticket.projectId, "MEMBER");
  if (denied) return denied;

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

  // Everyone else who follows the ticket. A mention already covers the comment.
  await notifyFollowers({
    ticket,
    actor: auth.session,
    audience: "assignees and watchers",
    also: [ticket.reporterId],
    except: notifiedUserIds,
    type: "COMMENTED",
    title: `New comment on ${ticket.key}`,
    message: `${auth.session.name}: ${parsed.data.body.trim().slice(0, 160)}`,
  });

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
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Comment id required" }, { status: 400 });

  const comment = await prisma.comment.findUnique({ where: { id }, include: { ticket: { select: { projectId: true } } } });
  if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, comment.ticket.projectId, "MEMBER");
  if (denied) return denied;

  if (comment.authorId !== auth.session.userId && auth.session.role !== "ADMIN") {
    return NextResponse.json({ error: "Not authorized to delete this comment" }, { status: 403 });
  }

  await prisma.comment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
