import { NotificationType, TicketPriority } from "@prisma/client";
import prisma from "@/backend/prisma";
import { isEmailConfigured } from "@/backend/mailer";

export async function logActivity(params: {
  ticketId?: string | null;
  projectId: string;
  actorId: string;
  action: string;
  field?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  metadata?: Record<string, unknown>;
}) {
  return prisma.activityLog.create({
    data: {
      ticketId: params.ticketId ?? null,
      projectId: params.projectId,
      actorId: params.actorId,
      action: params.action,
      field: params.field ?? null,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      metadata: JSON.stringify(params.metadata ?? {}),
    },
  });
}

export async function createNotification(params: {
  userId: string;
  actorId?: string | null;
  ticketId?: string | null;
  ticketKey?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  /** Page in the app to open, when it isn't about a ticket */
  link?: string;
  skipSelf?: boolean;
}) {
  if (params.skipSelf && params.actorId && params.userId === params.actorId) {
    return null;
  }

  const recipient = await prisma.user.findUnique({
    where: { id: params.userId },
    select: { email: true, isActive: true },
  });
  if (!recipient?.isActive) return null;

  const notif = await prisma.notification.create({
    data: {
      userId: params.userId,
      actorId: params.actorId ?? null,
      ticketId: params.ticketId ?? null,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link ?? null,
    },
  });

  // The email worker sends it. Without SMTP it is only recorded.
  await prisma.emailOutbox.create({
    data: {
      toEmail: recipient.email,
      subject: `[PyTicket] ${params.title}`,
      body: params.message,
      ticketKey: params.ticketKey ?? null,
      nextAttemptAt: isEmailConfigured() ? new Date() : null,
    },
  });

  return notif;
}

/** Notifies the people who follow a ticket, each of them once and never the person who acted. */
export async function notifyFollowers(params: {
  ticket: { id: string; key: string };
  actor: { userId: string };
  audience: "watchers" | "assignees and watchers";
  /** More people to notify, such as the reporter */
  also?: string[];
  /** People already told about this */
  except?: Iterable<string>;
  type: NotificationType;
  title: string;
  message: string;
}) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: params.ticket.id },
    select: {
      assigneeId: true,
      assignees: { select: { userId: true } },
      watchers: { select: { userId: true } },
    },
  });
  if (!ticket) return;

  const recipients = new Set([...ticket.watchers.map((w) => w.userId), ...(params.also ?? [])]);
  if (params.audience === "assignees and watchers") {
    for (const { userId } of ticket.assignees) recipients.add(userId);
    if (ticket.assigneeId) recipients.add(ticket.assigneeId);
  }
  for (const userId of params.except ?? []) recipients.delete(userId);
  recipients.delete(params.actor.userId);

  for (const userId of recipients) {
    await createNotification({
      userId,
      actorId: params.actor.userId,
      ticketId: params.ticket.id,
      ticketKey: params.ticket.key,
      type: params.type,
      title: params.title,
      message: params.message,
    });
  }
}

export async function dispatchSlackEvent(params: {
  projectId: string;
  event: string;
  ticketId?: string | null;
  message: string;
  force?: boolean;
}) {
  const project = await prisma.project.findUnique({
    where: { id: params.projectId },
    select: {
      id: true,
      slackEnabled: true,
      slackChannel: true,
      slackWebhookUrl: true,
      slackEvents: true,
    },
  });

  if (!project) return null;

  let subscribedEvents: string[] = [];
  try {
    subscribedEvents = JSON.parse(project.slackEvents || "[]");
  } catch {
    subscribedEvents = [];
  }

  if (!params.force && (!project.slackEnabled || !subscribedEvents.includes(params.event))) {
    return null;
  }

  let status = "LOGGED";
  if (project.slackWebhookUrl && project.slackWebhookUrl.startsWith("https://")) {
    try {
      const res = await fetch(project.slackWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: params.message,
          channel: project.slackChannel || "#pyticket-updates",
        }),
      });
      status = res.ok ? "SENT" : `FAILED_${res.status}`;
    } catch {
      status = "FAILED_NETWORK";
    }
  }

  return prisma.slackLog.create({
    data: {
      projectId: project.id,
      ticketId: params.ticketId ?? null,
      channel: project.slackChannel || "#pyticket-updates",
      message: params.message,
      status,
    },
  });
}

export async function captureSprintSnapshot(sprintId: string | null | undefined) {
  if (!sprintId) return;
  const sprint = await prisma.sprint.findUnique({
    where: { id: sprintId },
    include: {
      // Reports count points without subtasks too
      tickets: {
        where: { type: { not: "SUBTASK" } },
        include: { status: { select: { category: true } } },
      },
    },
  });
  if (!sprint || sprint.status !== "ACTIVE") return;

  const totalPoints = sprint.tickets.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
  const completedPoints = sprint.tickets
    .filter((t) => t.status.category === "DONE")
    .reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
  const remainingPoints = Math.max(0, totalPoints - completedPoints);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  await prisma.sprintSnapshot.upsert({
    where: {
      sprintId_date: {
        sprintId: sprint.id,
        date: today,
      },
    },
    create: {
      sprintId: sprint.id,
      date: today,
      totalPoints,
      completedPoints,
      remainingPoints,
    },
    update: {
      totalPoints,
      completedPoints,
      remainingPoints,
    },
  });
}

export async function runAutomations(params: {
  projectId: string;
  triggerEvent: string;
  ticketId: string;
  ticketKey: string;
  actorId: string;
  context?: {
    statusName?: string;
    statusId?: string;
    priority?: string;
    type?: string;
    title?: string;
  };
}) {
  const rules = await prisma.automationRule.findMany({
    where: {
      projectId: params.projectId,
      triggerEvent: params.triggerEvent,
      enabled: true,
    },
  });

  for (const rule of rules) {
    // Evaluate simple condition
    if (rule.conditionField && rule.conditionValue) {
      const ctxVal =
        rule.conditionField === "status"
          ? params.context?.statusName
          : rule.conditionField === "priority"
          ? params.context?.priority
          : rule.conditionField === "type"
          ? params.context?.type
          : undefined;
      if (ctxVal && ctxVal.toLowerCase() !== rule.conditionValue.toLowerCase()) {
        continue;
      }
    }

    try {
      switch (rule.actionType) {
        case "NOTIFY_USER":
          await createNotification({
            userId: rule.actionValue,
            actorId: params.actorId,
            ticketId: params.ticketId,
            ticketKey: params.ticketKey,
            type: "AUTOMATION",
            title: `Automation: ${rule.name}`,
            message: `${params.ticketKey} triggered "${rule.name}" (${params.context?.title ?? ""})`,
          });
          break;

        case "ASSIGN_USER":
          await prisma.ticket.update({
            where: { id: params.ticketId },
            data: {
              assigneeId: rule.actionValue,
              assignees: {
                connectOrCreate: {
                  where: { ticketId_userId: { ticketId: params.ticketId, userId: rule.actionValue } },
                  create: { userId: rule.actionValue },
                },
              },
            },
          });
          break;

        case "SET_PRIORITY":
          await prisma.ticket.update({
            where: { id: params.ticketId },
            data: { priority: rule.actionValue as TicketPriority },
          });
          break;

        case "POST_SLACK":
          await dispatchSlackEvent({
            projectId: params.projectId,
            event: "AUTOMATION",
            ticketId: params.ticketId,
            message: `[Automation: ${rule.name}] ${params.ticketKey}: ${rule.actionValue}`,
            force: true,
          });
          break;

        case "MOVE_PARENT_TO_STATUS": {
          const ticket = await prisma.ticket.findUnique({
            where: { id: params.ticketId },
            select: { parentId: true },
          });
          if (ticket?.parentId) {
            const siblings = await prisma.ticket.findMany({
              where: { parentId: ticket.parentId },
              include: { status: { select: { category: true } } },
            });
            const allDone = siblings.length > 0 && siblings.every((s) => s.status.category === "DONE");
            if (allDone) {
              const targetStatus = await prisma.workflowStatus.findFirst({
                where: {
                  projectId: params.projectId,
                  OR: [{ id: rule.actionValue }, { name: { equals: rule.actionValue, mode: "insensitive" } }],
                },
              });
              if (targetStatus) {
                await prisma.ticket.update({
                  where: { id: ticket.parentId },
                  data: { statusId: targetStatus.id },
                });
                await logActivity({
                  ticketId: ticket.parentId,
                  projectId: params.projectId,
                  actorId: params.actorId,
                  action: "AUTOMATION_STATUS_CHANGED",
                  field: "status",
                  newValue: targetStatus.name,
                  metadata: { ruleName: rule.name },
                });
              }
            }
          }
          break;
        }
      }

      await prisma.automationRule.update({
        where: { id: rule.id },
        data: {
          executionCount: { increment: 1 },
          lastRunAt: new Date(),
        },
      });
    } catch (err) {
      console.error(`Automation rule ${rule.id} failed:`, err);
    }
  }
}

export function computeBlockedInfo(ticket: {
  incomingLinks?: Array<{
    id: string;
    type: string;
    sourceTicket: {
      id: string;
      key: string;
      title: string;
      status: { name: string; category: string; color: string };
    };
  }>;
}) {
  const activeBlockers = (ticket.incomingLinks ?? []).filter(
    (link) => link.type === "BLOCKS" && link.sourceTicket.status.category !== "DONE"
  );
  return {
    isBlocked: activeBlockers.length > 0,
    blockers: activeBlockers.map((b) => ({
      id: b.sourceTicket.id,
      key: b.sourceTicket.key,
      title: b.sourceTicket.title,
      statusName: b.sourceTicket.status.name,
    })),
  };
}
