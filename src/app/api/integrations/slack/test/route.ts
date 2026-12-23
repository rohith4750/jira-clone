import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { dispatchSlackEvent } from "@/lib/ticket-events";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const body = await req.json();
  if (!body?.projectId) {
    return NextResponse.json({ error: "projectId required" }, { status: 400 });
  }

  const log = await dispatchSlackEvent({
    projectId: body.projectId,
    event: "TEST",
    message: `👋 Test notification from *PyTicket by Pycube* triggered by ${auth.session.name}. Slack integration is active!`,
    force: true,
  });

  return NextResponse.json({ ok: true, log });
}
