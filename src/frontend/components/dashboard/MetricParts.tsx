import React from "react";
import Link from "next/link";
import { formatDuration } from "@/shared/sla";
import type { MetricBar, RecentMetrics } from "@/shared/types/api";

/** Horizontal bars with their values, all in one colour because they measure one thing */
export function BarList({ rows, format = String, hrefFor, empty }: { rows: MetricBar[]; format?: (value: number) => string; hrefFor?: (row: MetricBar) => string; empty: string }) {
  if (rows.every((r) => r.value === 0)) {
    return <p className="flex flex-1 items-center justify-center px-6 py-8 text-center text-xs text-ink-muted">{empty}</p>;
  }
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <ul className="flex flex-1 flex-col justify-around gap-1 p-4">
      {rows.map((row) => {
        const content = (
          <>
            <span className="w-28 shrink-0 truncate text-ink-secondary" title={row.label}>{row.label}</span>
            <span className="min-w-0 flex-1">
              <span className="block h-3 rounded-r-[4px] bg-[#1a6fbe] dark:bg-[#3d8ad1]" style={{ width: `${(row.value / max) * 100}%` }} />
            </span>
            <span className="min-w-[28px] shrink-0 text-right font-semibold text-ink">{format(row.value)}</span>
          </>
        );
        const style = "-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px]";
        return (
          <li key={row.id}>
            {hrefFor ? <Link href={hrefFor(row)} className={`${style} hover:bg-surface-muted`}>{content}</Link> : <span className={style}>{content}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function formatDays(days: number | null): string {
  if (days === null) return "–";
  if (days < 1) return "Under 1 day";
  const rounded = days < 10 ? Math.round(days * 10) / 10 : Math.round(days);
  return `${rounded} ${rounded === 1 ? "day" : "days"}`;
}

/** The last 30 days in words, for the Overview and Reports */
export function describeRecent({ current, previous }: RecentMetrics) {
  return [
    { label: "Completed", value: String(current.completed), before: String(previous.completed) },
    { label: "Typical time to finish", value: formatDays(current.medianDays), before: formatDays(previous.medianDays) },
    { label: "Time logged", value: formatDuration(current.minutesLogged), before: formatDuration(previous.minutesLogged) },
  ];
}

export function RecentSummary({ recent }: { recent: RecentMetrics }) {
  return (
    <dl className="flex flex-1 flex-col justify-around divide-y divide-border px-4 py-1">
      {describeRecent(recent).map(({ label, value, before }) => (
        <div key={label} className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-[13px] text-ink-secondary">{label}</dt>
          <dd className="text-right">
            <span className="block text-lg font-bold leading-tight text-ink">{value}</span>
            <span className="text-[11px] text-ink-muted">{before} in the 30 days before</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
