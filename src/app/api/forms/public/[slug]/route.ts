import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { dispatchSlackEvent, logActivity, runAutomations } from "@/backend/ticket-events";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const form = await prisma.intakeForm.findUnique({
    where: { slug },
    include: {
      project: { select: { id: true, key: true, name: true, color: true } },
    },
  });

  if (!form || !form.enabled) {
    return NextResponse.json({ error: "Form not found or disabled" }, { status: 404 });
  }

  return NextResponse.json({
    form: {
      id: form.id,
      slug: form.slug,
      title: form.title,
      description: form.description,
      defaultType: form.defaultType,
      defaultPriority: form.defaultPriority,
      fields: (() => {
        try {
          return JSON.parse(form.fieldsJson || "[]");
        } catch {
          return [];
        }
      })(),
      project: form.project,
    },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const form = await prisma.intakeForm.findUnique({
    where: { slug },
    include: {
      project: {
        include: { statuses: { orderBy: { order: "asc" } } },
      },
    },
  });

  if (!form || !form.enabled) {
    return NextResponse.json({ error: "Form not found or disabled" }, { status: 404 });
  }

  const body = await req.json();
  const title = String(body?.title || "").trim();
  if (title.length < 3) {
    return NextResponse.json({ error: "Please provide a clear summary (at least 3 characters)" }, { status: 400 });
  }

  const submitterName = String(body?.submitterName || "External Submitter").trim();
  const submitterEmail = String(body?.submitterEmail || "").trim();
  const descriptionRaw = String(body?.description || "").trim();
  const extraFields = body?.extra && typeof body.extra === "object" ? body.extra : {};

  const extraLines = Object.entries(extraFields)
    .filter(([, v]) => Boolean(String(v || "").trim()))
    .map(([k, v]) => `**${k}:** ${String(v).trim()}`)
    .join("\n");

  const description = [
    descriptionRaw,
    extraLines ? `\n---\n${extraLines}` : "",
    `\n---\n*Submitted via intake form "${form.title}" by ${submitterName}${submitterEmail ? ` (${submitterEmail})` : ""}*`,
  ]
    .filter(Boolean)
    .join("\n");

  // A subtask needs a parent, which a form can't give it
  const requestedType = body?.type || form.defaultType;
  const type = requestedType === "SUBTASK" ? "TASK" : requestedType;

  const defaultStatus = form.project.statuses.find((s) => s.isDefault) || form.project.statuses[0];
  if (!defaultStatus) {
    return NextResponse.json({ error: "Project workflow is not configured" }, { status: 400 });
  }

  const ticket = await prisma.$transaction(async (tx) => {
    const updatedProject = await tx.project.update({
      where: { id: form.projectId },
      data: { ticketSeq: { increment: 1 } },
      select: { ticketSeq: true, key: true },
    });

    await tx.intakeForm.update({
      where: { id: form.id },
      data: { submissionsCount: { increment: 1 } },
    });

    return tx.ticket.create({
      data: {
        number: updatedProject.ticketSeq,
        key: `${updatedProject.key}-${updatedProject.ticketSeq}`,
        projectId: form.projectId,
        title: title.slice(0, 200),
        description,
        type,
        priority: body?.priority || form.defaultPriority,
        statusId: defaultStatus.id,
        reporterId: form.project.leadId,
      },
    });
  });

  await logActivity({
    ticketId: ticket.id,
    projectId: form.projectId,
    actorId: form.project.leadId,
    action: "FORM_SUBMITTED",
    field: "intakeForm",
    newValue: form.title,
  });

  await dispatchSlackEvent({
    projectId: form.projectId,
    event: "TICKET_CREATED",
    ticketId: ticket.id,
    message: `📥 Intake submission *${ticket.key}* via "${form.title}" by ${submitterName}: ${ticket.title}`,
  });

  await runAutomations({
    projectId: form.projectId,
    triggerEvent: "TICKET_CREATED",
    ticketId: ticket.id,
    ticketKey: ticket.key,
    actorId: form.project.leadId,
    context: {
      priority: ticket.priority,
      type: ticket.type,
      statusName: defaultStatus.name,
      title: ticket.title,
    },
  });

  return NextResponse.json({ ticketKey: ticket.key, id: ticket.id }, { status: 201 });
}
