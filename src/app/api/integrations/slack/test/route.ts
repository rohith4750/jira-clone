import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { dispatchSlackEvent } from "@/backend/ticket-events";

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  if (!body?.projectId) {
    return NextResponse.json({ error: "projectId required" }, { status: 400 });
  }

  const denied = await denyUnlessProjectRole(auth.session, String(body.projectId), "MANAGER");
  if (denied) return denied;

  const log = await dispatchSlackEvent({
    projectId: body.projectId,
    event: "TEST",
    message: `👋 Test notification from *PyTicket* triggered by ${auth.session.name}. Slack integration is active!`,
    force: true,
  });

  return NextResponse.json({ ok: true, log });
}
