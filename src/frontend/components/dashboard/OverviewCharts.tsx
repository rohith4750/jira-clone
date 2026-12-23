"use client";

import React from "react";
import Link from "next/link";
import { Tooltip } from "@mui/material";
import { format, subDays } from "date-fns";
import type { TicketPriority } from "@prisma/client";
import { PriorityIcon } from "@/frontend/components/ui/Badges";
import { dayOf, toDayKey } from "@/frontend/lib/calendar";
import { PRIORITY_META } from "@/shared/constants";
import type { DashboardData } from "@/shared/types/api";

const BLUE = "bg-[#1a6fbe] dark:bg-[#3d8ad1]";
const GREEN = "bg-[#1f9d6b]";
const GREY = "bg-[#8694a8]";
const FLOW_DAYS = 14;

const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

export function StatusBreakdown({ stats }: { stats: DashboardData["stats"] }) {
  const total = stats.openTickets + stats.doneTickets;
  const rows = [
    { label: "To do", value: stats.todoTickets, color: GREY },
    { label: "In progress", value: stats.inProgressTickets, color: BLUE },
    { label: "Done", value: stats.doneTickets, color: GREEN },
  ];
  return (
    <div className="flex flex-1 flex-col justify-between gap-4 p-4">
      <div>
        <span className="text-3xl font-bold text-ink">{percent(stats.doneTickets, total)}%</span>
        <span className="ml-2 text-xs text-ink-muted">of {total} tickets done</span>
      </div>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-surface-muted" aria-hidden>
        {rows.map((r) => r.value > 0 && <div key={r.label} className={r.color} style={{ flex: r.value }} />)}
      </div>
      <dl className="flex flex-col gap-2.5 text-[13px]">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-sm ${r.color}`} />
            <dt className="flex-1 text-ink-secondary">{r.label}</dt>
            <dd className="font-semibold text-ink">{r.value}</dd>
            <dd className="w-10 text-right text-ink-muted">{percent(r.value, total)}%</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function TicketFlow({ flow }: { flow: DashboardData["flow"] }) {
  const countOn = (times: string[], day: string) => times.filter((at) => dayOf(at) === day).length;
  const days = Array.from({ length: FLOW_DAYS }, (_, i) => {
    const date = subDays(new Date(), FLOW_DAYS - 1 - i);
    const key = toDayKey(date);
    return { key, date, created: countOn(flow.created, key), completed: countOn(flow.completed, key) };
  });
  const sum = (field: "created" | "completed") => days.reduce((n, d) => n + d[field], 0);
  const max = Math.max(1, ...days.flatMap((d) => [d.created, d.completed]));
  const bar = (value: number, color: string) => (
    <div className={`w-full max-w-[10px] rounded-t-[4px] ${color}`} style={{ height: `${(value / max) * 100}%` }} />
  );

  return (
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div className="flex gap-5 text-xs text-ink-secondary">
        <span className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-sm ${BLUE}`} /> Created <strong className="text-ink">{sum("created")}</strong>
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-sm ${GREEN}`} /> Completed <strong className="text-ink">{sum("completed")}</strong>
        </span>
      </div>
      <div className="flex min-h-[110px] flex-1 gap-2">
        <div className="flex flex-col justify-between text-right text-[10px] leading-none text-ink-muted" aria-hidden>
          <span>{max}</span>
          <span>0</span>
        </div>
        <div className="flex flex-1 border-y border-border">
          {days.map((d) => {
            const label = `${format(d.date, "EEE, MMM d")}: ${d.created} created, ${d.completed} completed`;
            return (
              <Tooltip key={d.key} title={label} arrow>
                <div
                  role="img"
                  aria-label={label}
                  tabIndex={0}
                  className="flex h-full flex-1 items-end justify-center gap-[2px] px-[2px] hover:bg-surface-muted"
                >
                  {bar(d.created, BLUE)}
                  {bar(d.completed, GREEN)}
                </div>
              </Tooltip>
            );
          })}
        </div>
      </div>
      <div className="flex justify-between pl-4 text-[10px] text-ink-muted" aria-hidden>
        <span>{format(days[0].date, "MMM d")}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

const PRIORITIES: TicketPriority[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

export function PriorityBreakdown({ counts, unassigned }: { counts: DashboardData["openByPriority"]; unassigned: number }) {
  const max = Math.max(1, ...PRIORITIES.map((p) => counts[p]));
  return (
    <div className="flex flex-1 flex-col justify-between gap-2 p-4">
      {PRIORITIES.map((p) => (
        <Link
          key={p}
          href={`/search?priority=${p}&open=true`}
          className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-surface-muted"
        >
          <PriorityIcon priority={p} />
          <span className="w-16 text-ink-secondary">{PRIORITY_META[p].label}</span>
          <span className="flex-1">
            <span className={`block h-3 rounded-r-[4px] ${BLUE}`} style={{ width: `${(counts[p] / max) * 100}%` }} />
          </span>
          <span className="w-7 text-right font-semibold text-ink">{counts[p]}</span>
        </Link>
      ))}
      <p className="border-t border-border pt-3 text-xs text-ink-muted">
        <strong className="text-ink">{unassigned}</strong> open {unassigned === 1 ? "ticket has" : "tickets have"} no assignee
      </p>
    </div>
  );
}
