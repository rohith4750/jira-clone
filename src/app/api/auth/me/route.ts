import { NextResponse } from "next/server";
import { getSession } from "@/backend/auth";
import prisma from "@/backend/prisma";

export async function GET() {
  const noStore = { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } };
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401, ...noStore });
  }

  const unreadCount = await prisma.notification.count({
    where: { userId: session.userId, isRead: false },
  });

  return NextResponse.json({ user: session, unreadCount }, noStore);
}
