import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createLinkSchema } from "@/lib/validations";
import { createNotification, dispatchSlackEvent, logActivity } from "@/lib/ticket-events";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const source = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    include: { status: true },
  });
  if (!source) return NextResponse.json({ error: "Source ticket not found" }, { status: 404 });

  const body = await req.json();
  const parsed = createLinkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid link" }, { status: 400 });
  }

  const target = await prisma.ticket.findFirst({
    where: {
      OR: [
        { key: parsed.data.targetTicketKey.toUpperCase().trim() },
        { id: parsed.data.targetTicketKey },
      ],
    },
  });
  if (!target) {
    return NextResponse.json(
      { error: `Ticket "${parsed.data.targetTicketKey}" not found` },
      { status: 404 }
    );
  }
  if (target.id === source.id) {
    return NextResponse.json({ error: "A ticket cannot link to itself" }, { status: 400 });
  }

  const existing = await prisma.ticketLink.findFirst({
    where: {
      sourceTicketId: source.id,
      targetTicketId: target.id,
      type: parsed.data.type,
    },
  });
  if (existing) {
    return NextResponse.json({ error: "This link already exists" }, { status: 409 });
  }

  const link = await prisma.ticketLink.create({
    data: {
      sourceTicketId: source.id,
      targetTicketId: target.id,
      type: parsed.data.type,
      createdById: auth.session.userId,
    },
    include: {
      targetTicket: { include: { status: true } },
    },
  });

  const label =
    parsed.data.type === "BLOCKS"
      ? `${source.key} blocks ${target.key}`
      : parsed.data.type === "DUPLICATES"
      ? `${source.key} duplicates ${target.key}`
      : `${source.key} relates to ${target.key}`;

  await logActivity({
    ticketId: source.id,
    projectId: source.projectId,
    actorId: auth.session.userId,
    action: "LINK_ADDED",
    field: "link",
    newValue: label,
  });

  if (parsed.data.type === "BLOCKS" && source.status.category !== "DONE") {
    if (target.assigneeId) {
      await createNotification({
        userId: target.assigneeId,
        actorId: auth.session.userId,
        ticketId: target.id,
        ticketKey: target.key,
        type: "BLOCKED",
        title: `${target.key} is now blocked by ${source.key}`,
        message: `${auth.session.name} marked ${source.key} as blocking ${target.key}.`,
        skipSelf: true,
      });
    }
    await dispatchSlackEvent({
      projectId: target.projectId,
      event: "BLOCKED",
      ticketId: target.id,
      message: `🚧 *${target.key}* is now *BLOCKED* by *${source.key}* (${source.title})`,
    });
  }

  return NextResponse.json({ link }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Link id required" }, { status: 400 });

  await prisma.ticketLink.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
