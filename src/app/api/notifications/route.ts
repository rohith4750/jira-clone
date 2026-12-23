import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const unreadOnly = searchParams.get("unread") === "true";

  const [notifications, unreadCount, emails] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId: auth.session.userId,
        ...(unreadOnly ? { isRead: false } : {}),
      },
      include: {
        actor: { select: SAFE_USER_SELECT },
        ticket: { select: { id: true, key: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.notification.count({
      where: { userId: auth.session.userId, isRead: false },
    }),
    prisma.emailOutbox.findMany({
      where: { toEmail: auth.session.email },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return NextResponse.json({ notifications, unreadCount, emails });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const body = await req.json();

  if (body?.markAll) {
    await prisma.notification.updateMany({
      where: { userId: auth.session.userId, isRead: false },
      data: { isRead: true },
    });
    return NextResponse.json({ ok: true, unreadCount: 0 });
  }

  if (body?.id) {
    await prisma.notification.updateMany({
      where: { id: body.id, userId: auth.session.userId },
      data: { isRead: true },
    });
  }

  const unreadCount = await prisma.notification.count({
    where: { userId: auth.session.userId, isRead: false },
  });

  return NextResponse.json({ ok: true, unreadCount });
}
