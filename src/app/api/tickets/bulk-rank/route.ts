import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const body = await req.json();
  const updates = Array.isArray(body?.updates) ? body.updates : [];

  if (updates.length === 0) {
    return NextResponse.json({ error: "updates array required" }, { status: 400 });
  }

  await prisma.$transaction(
    updates.map((u: { id: string; rank: number; statusId?: string }) => {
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
