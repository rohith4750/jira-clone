import { differenceInCalendarDays, subDays } from "date-fns";
import type { Prisma } from "@prisma/client";
import prisma from "@/backend/prisma";
import type { MetricBar, RecentMetrics } from "@/shared/types/api";

const PERIOD_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

interface MetricTicket {
  createdAt: Date;
  resolvedAt: Date | null;
  status: { category: string };
}

const isDone = (t: MetricTicket) => t.status.category === "DONE";

/** The middle value, which one ticket left open for a year can't distort as it would an average */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function completedBetween(tickets: MetricTicket[], from: Date, to: Date) {
  const days = tickets.flatMap((t) =>
    isDone(t) && t.resolvedAt && t.resolvedAt >= from && t.resolvedAt < to ? [Math.max(0, t.resolvedAt.getTime() - t.createdAt.getTime()) / DAY_MS] : []
  );
  return { completed: days.length, medianDays: median(days) };
}

/** Work finished in the last 30 days and the 30 before, in the projects that `project` matches. Time logged on subtasks counts too. */
export async function getRecentMetrics(tickets: MetricTicket[], project: Prisma.ProjectWhereInput): Promise<{ recent: RecentMetrics; loggedByPerson: MetricBar[] }> {
  const now = new Date();
  const start = subDays(now, PERIOD_DAYS);
  const previousStart = subDays(now, PERIOD_DAYS * 2);
  const where = { ticket: { project } };
  const [logged, previous] = await Promise.all([
    prisma.workLog.groupBy({ by: ["userId"], where: { ...where, loggedAt: { gte: start } }, _sum: { minutes: true } }),
    prisma.workLog.aggregate({ where: { ...where, loggedAt: { gte: previousStart, lt: start } }, _sum: { minutes: true } }),
  ]);
  const people = await prisma.user.findMany({ where: { id: { in: logged.map((l) => l.userId) } }, select: { id: true, name: true } });
  const loggedByPerson = logged
    .map((l) => ({ id: l.userId, label: people.find((p) => p.id === l.userId)?.name ?? "Unknown", value: l._sum.minutes ?? 0 }))
    .sort((a, b) => b.value - a.value);

  return {
    recent: {
      current: { ...completedBetween(tickets, start, new Date(now.getTime() + DAY_MS)), minutesLogged: loggedByPerson.reduce((sum, p) => sum + p.value, 0) },
      previous: { ...completedBetween(tickets, previousStart, start), minutesLogged: previous._sum.minutes ?? 0 },
    },
    loggedByPerson,
  };
}

/** How long the open tickets have existed */
export function getOpenAges(tickets: MetricTicket[]): MetricBar[] {
  const now = new Date();
  const ages = tickets.filter((t) => !isDone(t)).map((t) => differenceInCalendarDays(now, t.createdAt));
  const count = (from: number, to: number) => ages.filter((age) => age >= from && age < to).length;
  return [
    { id: "week", label: "Under 1 week", value: count(-Infinity, 7) },
    { id: "month", label: "1 to 4 weeks", value: count(7, 28) },
    { id: "quarter", label: "4 to 12 weeks", value: count(28, 84) },
    { id: "older", label: "Over 12 weeks", value: count(84, Infinity) },
  ];
}
