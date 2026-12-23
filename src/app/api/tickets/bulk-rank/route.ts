import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { captureSprintSnapshot } from "@/lib/ticket-events";

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth("MEMBER");
  if (auth.error) return auth.error;

  const body = await req.json();
  const updates = Array.isArray(body?.updates) ? body.updates : [];

  if (updates.length === 0) {
    return NextResponse.json({ error: "updates array required" }, { status: 400 });
  }

  const touchedSprints = new Set<string>();

  await prisma.$transaction(
    updates.map((u: { id: string; rank: number; sprintId?: string | null; statusId?: string }) => {
      if (u.sprintId) touchedSprints.add(u.sprintId);
      return prisma.ticket.update({
        where: { id: u.id },
        data: {
          rank: Number(u.rank),
          ...(u.sprintId !== undefined ? { sprintId: u.sprintId } : {}),
          ...(u.statusId !== undefined ? { statusId: u.statusId } : {}),
        },
      });
    })
  );

  for (const sid of touchedSprints) {
    await captureSprintSnapshot(sid);
  }

  return NextResponse.json({ ok: true });
}
