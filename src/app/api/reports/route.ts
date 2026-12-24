import { NextRequest, NextResponse } from "next/server";
import { eachDayOfInterval, format, subDays } from "date-fns";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { visibleProjects } from "@/backend/project-access";
import { getOpenAges, getRecentMetrics } from "@/backend/metrics";
import { computeBlockedInfo } from "@/backend/ticket-events";
import { PRIORITY_META, TYPE_META } from "@/shared/constants";
import { csvEscape } from "@/shared/utils";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const projectKey = searchParams.get("projectKey");
  const sprintIdParam = searchParams.get("sprintId");
  const exportFormat = searchParams.get("format");

  const projects = await prisma.project.findMany({
    where: visibleProjects(auth.session),
    select: { id: true, key: true, name: true, color: true },
    orderBy: { createdAt: "asc" },
  });

  const activeProject =
    projects.find((p) => p.key === projectKey?.toUpperCase()) || projects[0] || null;

  if (!activeProject) {
    return NextResponse.json({
      projects: [],
      sprints: [],
      burndown: [],
      velocity: [],
      workload: [],
      statusBreakdown: [],
      openByPriority: [],
      openByType: [],
      openAges: [],
      loggedByPerson: [],
      recent: (await getRecentMetrics([], { id: { in: [] } })).recent,
      flow: { created: [], completed: [] },
      openDueDates: [],
      summary: { total: 0, done: 0, open: 0, blocked: 0, totalPoints: 0, donePoints: 0, completionRate: 0 },
    });
  }

  const sprints = await prisma.sprint.findMany({
    where: { projectId: activeProject.id },
    include: {
      snapshots: { orderBy: { date: "asc" } },
      tickets: {
        where: { type: { not: "SUBTASK" } },
        select: { id: true, storyPoints: true, status: { select: { category: true } } },
      },
    },
    orderBy: { order: "asc" },
  });

  const tickets = await prisma.ticket.findMany({
    where: { projectId: activeProject.id, type: { not: "SUBTASK" } },
    include: {
      status: true,
      assignee: { select: { id: true, name: true, avatarColor: true, title: true } },
      assignees: { include: { user: { select: { id: true, name: true, avatarColor: true, title: true } } } },
      sprint: { select: { id: true, name: true } },
      release: { select: { id: true, name: true } },
      incomingLinks: {
        where: { type: "BLOCKS" },
        include: {
          sourceTicket: {
            select: {
              id: true,
              key: true,
              title: true,
              status: { select: { name: true, category: true, color: true } },
            },
          },
        },
      },
    },
    orderBy: { number: "asc" },
  });

  // CSV export support
  if (exportFormat === "csv") {
    const header = ["Key", "Title", "Type", "Priority", "Status", "Assignee", "Sprint", "Release", "Points", "Blocked"].join(",");
    const rows = tickets.map((t) =>
      [
        t.key,
        t.title,
        t.type,
        t.priority,
        t.status.name,
        t.assignees && t.assignees.length > 0
          ? t.assignees.map((a) => a.user.name).join(" / ")
          : t.assignee?.name ?? "Unassigned",
        t.sprint?.name ?? "Backlog",
        t.release?.name ?? "None",
        t.storyPoints ?? 0,
        computeBlockedInfo(t).isBlocked ? "Yes" : "No",
      ]
        .map(csvEscape)
        .join(",")
    );
    const csv = [header, ...rows].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="pyticket-${activeProject.key.toLowerCase()}-report.csv"`,
      },
    });
  }

  // Pick sprint for burndown
  const selectedSprint =
    sprints.find((s) => s.id === sprintIdParam) ||
    sprints.find((s) => s.status === "ACTIVE") ||
    sprints[sprints.length - 1] ||
    null;

  let burndown: Array<{ date: string; ideal: number; actual: number | null; completed: number | null }> = [];
  if (selectedSprint && selectedSprint.startDate && selectedSprint.endDate) {
    const start = new Date(selectedSprint.startDate);
    const end = new Date(selectedSprint.endDate);
    const days = eachDayOfInterval({ start, end });
    const snapshotMap = new Map(
      selectedSprint.snapshots.map((sn) => [format(new Date(sn.date), "yyyy-MM-dd"), sn])
    );

    const startPoints =
      selectedSprint.snapshots[0]?.totalPoints ||
      selectedSprint.tickets.reduce((s, t) => s + (t.storyPoints ?? 0), 0);

    const stepCount = Math.max(1, days.length - 1);
    const todayKey = format(new Date(), "yyyy-MM-dd");

    burndown = days.map((day, i) => {
      const key = format(day, "yyyy-MM-dd");
      const snap = snapshotMap.get(key);
      const ideal = Math.max(0, Math.round(startPoints - (startPoints / stepCount) * i));
      return {
        date: format(day, "MMM d"),
        ideal,
        actual: snap ? snap.remainingPoints : key <= todayKey && i === 0 ? startPoints : null,
        completed: snap ? snap.completedPoints : null,
      };
    });
  }

  // Velocity (points per sprint)
  const velocity = sprints.map((s) => ({
    name: s.name.replace(/—.*$/, "").trim(),
    fullName: s.name,
    status: s.status,
    // Unfinished tickets leave a completed sprint, so its total comes from the snapshot taken just before
    committed:
      (s.status === "COMPLETED" ? s.snapshots[s.snapshots.length - 1]?.totalPoints : undefined) ??
      s.tickets.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0),
    completed: s.tickets
      .filter((t) => t.status.category === "DONE")
      .reduce((sum, t) => sum + (t.storyPoints ?? 0), 0),
  }));

  // Open tickets per person
  const workloadMap = new Map<
    string,
    { name: string; color: string; open: number; blocked: number; inProgress: number; done: number; points: number }
  >();
  for (const t of tickets) {
    const people =
      t.assignees && t.assignees.length > 0
        ? t.assignees.map((a) => a.user)
        : t.assignee
        ? [t.assignee]
        : [null];

    for (const person of people) {
      const id = person?.id ?? "unassigned";
      const entry = workloadMap.get(id) ?? {
        name: person?.name ?? "Unassigned",
        color: person?.avatarColor ?? "#94a3b8",
        open: 0,
        blocked: 0,
        inProgress: 0,
        done: 0,
        points: 0,
      };
      const isDone = t.status.category === "DONE";
      if (isDone) entry.done += 1;
      else {
        entry.open += 1;
        entry.points += t.storyPoints ?? 0;
        if (t.status.category === "IN_PROGRESS") entry.inProgress += 1;
        if (computeBlockedInfo(t).isBlocked) entry.blocked += 1;
      }
      workloadMap.set(id, entry);
    }
  }
  const workload = Array.from(workloadMap.values()).sort((a, b) => b.open - a.open);

  // Status breakdown
  const statusMap = new Map<string, { name: string; color: string; count: number; order: number }>();
  for (const t of tickets) {
    const entry = statusMap.get(t.statusId) ?? {
      name: t.status.name,
      color: t.status.color,
      count: 0,
      order: t.status.order,
    };
    entry.count += 1;
    statusMap.set(t.statusId, entry);
  }
  const statusBreakdown = Array.from(statusMap.values()).sort((a, b) => a.order - b.order);

  const openTickets = tickets.filter((t) => t.status.category !== "DONE");
  const openByPriority = (["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((p) => ({
    id: p,
    label: PRIORITY_META[p].label,
    value: openTickets.filter((t) => t.priority === p).length,
  }));
  const openByType = (["EPIC", "STORY", "TASK", "BUG"] as const).map((type) => ({
    id: type,
    label: TYPE_META[type].label,
    value: openTickets.filter((t) => t.type === type).length,
  }));
  const { recent, loggedByPerson } = await getRecentMetrics(tickets, { id: activeProject.id });
  // A little more than the 12 weeks shown, to cover every time zone
  const flowStart = subDays(new Date(), 86);

  const total = tickets.length;
  const done = tickets.filter((t) => t.status.category === "DONE").length;
  const blocked = tickets.filter((t) => computeBlockedInfo(t).isBlocked).length;
  const totalPoints = tickets.reduce((s, t) => s + (t.storyPoints ?? 0), 0);
  const donePoints = tickets
    .filter((t) => t.status.category === "DONE")
    .reduce((s, t) => s + (t.storyPoints ?? 0), 0);

  return NextResponse.json({
    projects,
    activeProject,
    sprints: sprints.map((s) => ({ id: s.id, name: s.name, status: s.status })),
    selectedSprintId: selectedSprint?.id ?? null,
    burndown,
    velocity,
    workload,
    statusBreakdown,
    openByPriority,
    openByType,
    openAges: getOpenAges(tickets),
    loggedByPerson,
    recent,
    flow: {
      created: tickets.flatMap((t) => (t.createdAt >= flowStart ? [t.createdAt] : [])),
      completed: tickets.flatMap((t) => (t.status.category === "DONE" && t.resolvedAt && t.resolvedAt >= flowStart ? [t.resolvedAt] : [])),
    },
    openDueDates: openTickets.flatMap((t) => (t.dueDate ? [t.dueDate] : [])),
    summary: {
      total,
      done,
      open: total - done,
      blocked,
      totalPoints,
      donePoints,
      completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
    },
  });
}
