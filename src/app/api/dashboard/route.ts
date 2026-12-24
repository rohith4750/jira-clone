import { NextResponse } from "next/server";
import type { TicketPriority } from "@prisma/client";
import { addDays, subDays } from "date-fns";
import prisma from "@/backend/prisma";
import { getOpenAges, getRecentMetrics } from "@/backend/metrics";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { getVisibleProjectIds, visibleProjects } from "@/backend/project-access";
import { TICKET_CARD_INCLUDE, serializeTicketCard } from "@/backend/ticket-queries";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const project = visibleProjects(auth.session);
  const [visibleIds, projects, allTicketsRaw, activeSprints, recentActivity, unreadNotifications] =
    await Promise.all([
      getVisibleProjectIds(auth.session),
      prisma.project.findMany({
        where: project,
        include: {
          lead: { select: SAFE_USER_SELECT },
          statuses: { orderBy: { order: "asc" } },
          sprints: { where: { status: "ACTIVE" }, take: 1 },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.ticket.findMany({
        where: { project, type: { not: "SUBTASK" } },
        include: TICKET_CARD_INCLUDE,
        orderBy: [{ updatedAt: "desc" }],
      }),
      prisma.sprint.findMany({
        where: { project, status: "ACTIVE" },
        include: {
          project: { select: { id: true, key: true, name: true, color: true } },
          tickets: {
            where: { type: { not: "SUBTASK" } },
            select: { storyPoints: true, status: { select: { category: true } } },
          },
        },
      }),
      prisma.activityLog.findMany({
        where: { project },
        include: {
          actor: { select: SAFE_USER_SELECT },
          ticket: { select: { id: true, key: true, title: true } },
          project: { select: { key: true, name: true, color: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.notification.count({
        where: { userId: auth.session.userId, isRead: false },
      }),
    ]);

  const allTickets = allTicketsRaw.map((t) => serializeTicketCard(t, visibleIds));
  const myTickets = allTickets.filter(
    (t) =>
      t.status.category !== "DONE" &&
      (t.assigneeId === auth.session.userId ||
        t.assignees?.some((a) => a.user.id === auth.session.userId))
  );
  const blockedTickets = allTickets.filter(
    (t) => t.isBlocked && t.status.category !== "DONE"
  );
  const openTickets = allTickets.filter((t) => t.status.category !== "DONE");
  const doneTickets = allTickets.filter((t) => t.status.category === "DONE");

  const { recent } = await getRecentMetrics(allTicketsRaw, project);
  const byPerson = new Map<string, { id: string; label: string; value: number }>();
  for (const t of openTickets) {
    const people = t.assignees.length > 0 ? t.assignees.map((a) => a.user) : t.assignee ? [t.assignee] : [];
    for (const { id, name } of people) {
      byPerson.set(id, { id, label: name, value: (byPerson.get(id)?.value ?? 0) + 1 });
    }
  }

  const countOpen = (priority: TicketPriority) => openTickets.filter((t) => t.priority === priority).length;
  // One day wider than the browser shows, to cover every time zone
  const flowStart = subDays(new Date(), 15).toISOString();
  const dueLimit = addDays(new Date(), 9).toISOString();

  return NextResponse.json({
    stats: {
      totalProjects: projects.length,
      openTickets: openTickets.length,
      myOpenTickets: myTickets.length,
      blockedTickets: blockedTickets.length,
      doneTickets: doneTickets.length,
      unreadNotifications,
      todoTickets: openTickets.filter((t) => t.status.category === "TODO").length,
      inProgressTickets: openTickets.filter((t) => t.status.category === "IN_PROGRESS").length,
      unassignedTickets: openTickets.filter((t) => !t.assigneeId && t.assignees.length === 0).length,
    },
    openByPriority: {
      CRITICAL: countOpen("CRITICAL"),
      HIGH: countOpen("HIGH"),
      MEDIUM: countOpen("MEDIUM"),
      LOW: countOpen("LOW"),
    },
    flow: {
      created: allTickets.map((t) => t.createdAt).filter((at) => at >= flowStart),
      completed: doneTickets.flatMap((t) => (t.resolvedAt && t.resolvedAt >= flowStart ? [t.resolvedAt] : [])),
    },
    dueTickets: openTickets
      .flatMap(({ id, key, title, type, priority, dueDate }) =>
        dueDate && dueDate <= dueLimit ? [{ id, key, title, type, priority, dueDate }] : []
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    recent,
    openAges: getOpenAges(allTicketsRaw),
    openByPerson: Array.from(byPerson.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 5),
    myTickets: myTickets.slice(0, 20),
    blockedTickets: blockedTickets.slice(0, 20),
    projects: projects.map((p) => {
      const pTickets = allTickets.filter((t) => t.projectId === p.id);
      const pDone = pTickets.filter((t) => t.status.category === "DONE").length;
      return {
        id: p.id,
        key: p.key,
        name: p.name,
        description: p.description,
        color: p.color,
        lead: p.lead,
        activeSprintName: p.sprints[0]?.name ?? null,
        totalTickets: pTickets.length,
        doneTickets: pDone,
        blockedTickets: pTickets.filter((t) => t.isBlocked && t.status.category !== "DONE").length,
        progressPct: pTickets.length > 0 ? Math.round((pDone / pTickets.length) * 100) : 0,
      };
    }),
    activeSprints: activeSprints.map((s) => {
      const totalPoints = s.tickets.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
      const completedPoints = s.tickets
        .filter((t) => t.status.category === "DONE")
        .reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
      return {
        id: s.id,
        name: s.name,
        goal: s.goal,
        endDate: s.endDate ? s.endDate.toISOString() : null,
        project: s.project,
        totalTickets: s.tickets.length,
        doneTickets: s.tickets.filter((t) => t.status.category === "DONE").length,
        totalPoints,
        completedPoints,
        progressPct: totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0,
      };
    }),
    recentActivity,
  });
}
