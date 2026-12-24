"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { addDays, addMonths, format, isSameMonth, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, Loader2, Tag } from "lucide-react";
import { useGetProjectQuery, useGetReleasesQuery, useGetSprintsQuery } from "@/frontend/api/services/projects-api";
import { useGetTicketsQuery } from "@/frontend/api/services/tickets-api";
import { ProjectHeader } from "@/frontend/components/projects/ProjectHeader";
import { TypeIcon } from "@/frontend/components/ui/Badges";
import { MissingRecord } from "@/frontend/components/ui/LoadError";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import { dayOf, getMonthWeeks, toDayKey, type DayKey } from "@/frontend/lib/calendar";
import { useAppActions } from "@/frontend/store/hooks";
import type { ReleaseDTO, SprintDTO, TicketCardDTO } from "@/shared/types";
import { cn } from "@/shared/utils";

const NO_SPRINTS: SprintDTO[] = [];
const NO_RELEASES: ReleaseDTO[] = [];
const NO_TICKETS: TicketCardDTO[] = [];

const MAX_TICKETS = 500;
const VISIBLE_PER_DAY = 4;

function groupByDay<T>(items: T[], getDate: (item: T) => string | null): Map<DayKey, T[]> {
  const days = new Map<DayKey, T[]>();
  for (const item of items) {
    const date = getDate(item);
    if (!date) continue;
    const day = dayOf(date);
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return days;
}

export default function CalendarPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { openTicket } = useAppActions();

  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [expandedDays, setExpandedDays] = useState<DayKey[]>([]);
  const weeks = useMemo(() => getMonthWeeks(month), [month]);

  const live = useLivePolling();
  const { currentData: project, isFetching: projectFetching, error: projectError } = useGetProjectQuery(projectKey);
  const { currentData: sprints = NO_SPRINTS } = useGetSprintsQuery(projectKey, live);
  const { currentData: releases = NO_RELEASES } = useGetReleasesQuery(projectKey, live);
  // One day wider on each side, for dates that fall on another day in this time zone
  const { currentData: loadedTickets, isFetching: ticketsFetching } = useGetTicketsQuery(
    {
      projectKey,
      includeSubtasks: true,
      dueFrom: toDayKey(addDays(weeks[0][0], -1)),
      dueTo: toDayKey(addDays(weeks[weeks.length - 1][6], 1)),
      limit: MAX_TICKETS,
    },
    live
  );
  const tickets = loadedTickets ?? NO_TICKETS;

  const ticketsByDay = useMemo(() => groupByDay(tickets, (t) => t.dueDate), [tickets]);
  const releasesByDay = useMemo(() => groupByDay(releases, (r) => r.releaseDate), [releases]);

  if (projectFetching && !project) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <MissingRecord what="Project" error={projectError} />;

  const today = toDayKey(new Date());

  return (
    <div className="flex flex-col min-h-full">
      <ProjectHeader
        projectKey={project.key}
        projectName={project.name}
        projectColor={project.color}
        description={project.description}
      />

      <div className="space-y-3 p-4 lg:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary px-2 py-1.5" aria-label="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))}>
            <ChevronLeft size={14} />
          </button>
          <button type="button" className="btn-secondary px-2 py-1.5" aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
            <ChevronRight size={14} />
          </button>
          <button type="button" className="btn-secondary py-1.5 text-xs" onClick={() => setMonth(startOfMonth(new Date()))}>
            Today
          </button>
          <h2 className="ml-1 text-base font-bold text-ink" aria-live="polite">{format(month, "MMMM yyyy")}</h2>
          {ticketsFetching && !loadedTickets && <Loader2 size={14} className="animate-spin text-ink-muted" aria-label="Loading tickets" />}
          <span className="ml-auto text-xs text-ink-muted">Tickets appear on their due date</span>
        </div>

        {tickets.length >= MAX_TICKETS && (
          <p className="text-xs text-ink-secondary">Showing the first {MAX_TICKETS} tickets of this month. Some are missing here.</p>
        )}

        <div className="card overflow-x-auto">
          <div className="min-w-[840px]">
            <div className="grid grid-cols-7 border-b border-border bg-surface-muted/40">
              {weeks[0].map((day) => (
                <div key={day.getDay()} className="px-2 py-1.5 text-[11px] font-semibold uppercase text-ink-muted">
                  {format(day, "EEE")}
                </div>
              ))}
            </div>

            {weeks.map((week) => {
              const weekStart = toDayKey(week[0]);
              return (
                <div key={weekStart} className="relative border-b border-border last:border-b-0">
                  {/* Cell backgrounds, behind sprint bars that cross several days */}
                  <div className="absolute inset-0 grid grid-cols-7" aria-hidden>
                    {week.map((day) => (
                      <div
                        key={toDayKey(day)}
                        className={cn(
                          "border-r border-border last:border-r-0",
                          !isSameMonth(day, month) && "bg-surface-muted/50"
                        )}
                      />
                    ))}
                  </div>

                  <div className="relative">
                    <div className="grid grid-cols-7">
                      {week.map((day) => {
                        const isToday = toDayKey(day) === today;
                        return (
                          <div key={toDayKey(day)} className="px-1.5 pt-1.5">
                            <span
                              aria-current={isToday ? "date" : undefined}
                              className={cn(
                                "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold",
                                isToday ? "bg-brand-600 text-white" : isSameMonth(day, month) ? "text-ink" : "text-ink-muted"
                              )}
                            >
                              {format(day, "d")}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-7 gap-y-0.5 pt-1">
                      {sprints.map((sprint) => (
                        <SprintBar key={sprint.id} sprint={sprint} week={week.map(toDayKey)} projectKey={project.key} />
                      ))}
                    </div>

                    <div className="grid grid-cols-7">
                      {week.map((day) => {
                        const key = toDayKey(day);
                        const dayTickets = ticketsByDay.get(key) ?? [];
                        const expanded = expandedDays.includes(key);
                        const hidden = dayTickets.length - VISIBLE_PER_DAY;
                        return (
                          <div
                            key={key}
                            role="group"
                            aria-label={format(day, "MMMM d, yyyy")}
                            className="min-h-[76px] min-w-0 space-y-1 p-1.5"
                          >
                            {(releasesByDay.get(key) ?? []).map((r) => (
                              <Link
                                key={r.id}
                                href={`/projects/${project.key}/releases`}
                                title={`Release ${r.name}`}
                                className="flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              >
                                <Tag size={11} className="shrink-0" />
                                <span className="truncate">{r.name}</span>
                              </Link>
                            ))}
                            {(expanded ? dayTickets : dayTickets.slice(0, VISIBLE_PER_DAY)).map((t) => (
                              <CalendarTicket key={t.id} ticket={t} overdue={key < today} onOpen={() => openTicket(t.key)} />
                            ))}
                            {hidden > 0 && (
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() =>
                                  setExpandedDays((days) => (expanded ? days.filter((d) => d !== key) : [...days, key]))
                                }
                                className="px-1 text-[11px] font-medium text-ink-muted hover:text-ink"
                              >
                                {expanded ? "Show less" : `+${hidden} more`}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The part of a sprint that falls in one week. */
function SprintBar({ sprint, week, projectKey }: { sprint: SprintDTO; week: DayKey[]; projectKey: string }) {
  if (!sprint.startDate || !sprint.endDate) return null;
  const start = dayOf(sprint.startDate);
  const end = dayOf(sprint.endDate);
  const covered = week.filter((day) => day >= start && day <= end);
  if (covered.length === 0) return null;

  return (
    <Link
      href={`/projects/${projectKey}/backlog`}
      title={`${sprint.name} (${sprint.status.toLowerCase()})`}
      style={{ gridColumn: `${week.indexOf(covered[0]) + 1} / span ${covered.length}` }}
      className={cn(
        "truncate px-2 py-0.5 text-[11px] font-semibold",
        covered[0] === start && "ml-1 rounded-l",
        covered[covered.length - 1] === end && "mr-1 rounded-r",
        sprint.status === "ACTIVE" && "bg-brand-600 text-white",
        sprint.status === "PLANNED" && "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
        sprint.status === "COMPLETED" && "bg-surface-muted text-ink-secondary"
      )}
    >
      {sprint.name}
    </Link>
  );
}

function CalendarTicket({ ticket, overdue, onOpen }: { ticket: TicketCardDTO; overdue: boolean; onOpen: () => void }) {
  const done = ticket.status.category === "DONE";
  const late = overdue && !done;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${ticket.key}: ${ticket.title} · ${ticket.status.name}${late ? " · Overdue" : ""}`}
      className={cn(
        "flex w-full items-center gap-1 rounded border bg-surface-elevated px-1.5 py-0.5 text-left text-[11px] text-ink hover:border-brand-500",
        late ? "border-red-300 dark:border-red-800" : "border-border"
      )}
    >
      <TypeIcon type={ticket.type} />
      <span className={cn("shrink-0 font-mono text-[10px]", late ? "text-red-600 dark:text-red-400" : "text-ink-muted")}>
        {ticket.key}
      </span>
      <span className={cn("truncate", done && "text-ink-muted line-through")}>{ticket.title}</span>
    </button>
  );
}
