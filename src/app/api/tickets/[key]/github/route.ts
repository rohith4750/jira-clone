import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { createGithubLinkSchema } from "@/backend/validations";
import { logActivity } from "@/backend/ticket-events";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const ticket = await prisma.ticket.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    select: { id: true, key: true, projectId: true },
  });
  if (!ticket) return NextResponse.json({ error: "Ticket not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, ticket.projectId, "MEMBER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = createGithubLinkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid GitHub link" }, { status: 400 });
  }

  const link = await prisma.githubLink.create({
    data: {
      ticketId: ticket.id,
      kind: parsed.data.kind,
      externalId: parsed.data.externalId,
      title: parsed.data.title,
      url: parsed.data.url,
      branch: parsed.data.branch ?? null,
      author: parsed.data.author,
      status: parsed.data.status,
    },
  });

  await logActivity({
    ticketId: ticket.id,
    projectId: ticket.projectId,
    actorId: auth.session.userId,
    action: "GITHUB_LINKED",
    field: parsed.data.kind.toLowerCase(),
    newValue: `${parsed.data.externalId}: ${parsed.data.title}`,
  });

  return NextResponse.json({ githubLink: link }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const link = await prisma.githubLink.findUnique({ where: { id }, select: { ticket: { select: { projectId: true } } } });
  if (!link) return NextResponse.json({ error: "Link not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, link.ticket.projectId, "MEMBER");
  if (denied) return denied;

  await prisma.githubLink.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
