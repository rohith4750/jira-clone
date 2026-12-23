"use client";

import React, { useState } from "react";
import { addDays, format, startOfWeek, subWeeks } from "date-fns";
import { Alert, MenuItem, TextField } from "@mui/material";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertOctagon, BarChart3, CalendarClock, CheckCircle2, Clock, Download, Layers, Loader2, Timer, TrendingDown } from "lucide-react";
import { getErrorMessage } from "@/frontend/api/errors";
import { useGetReportsQuery } from "@/frontend/api/services/workspace-api";
import { BarList, describeRecent } from "@/frontend/components/dashboard/MetricParts";
import { Panel } from "@/frontend/components/dashboard/Panel";
import { dayOf, toDayKey } from "@/frontend/lib/calendar";
import { formatDuration } from "@/shared/sla";
import type { ReportData } from "@/shared/types/api";

export default function ReportsPage() {
  const [pickedProject, setProjectKey] = useState("");
  const [pickedSprint, setSprintId] = useState("");
  const {
    data,
    isFetching: loading,
    error: loadError,
  } = useGetReportsQuery({ projectKey: pickedProject, sprintId: pickedSprint });

  // Until the user picks one, show the project and sprint the server chose
  const projectKey = pickedProject || data?.activeProject?.key || "";
  const sprintId = pickedSprint || data?.selectedSprintId || "";
  const error = loadError
    ? getErrorMessage(loadError, "Could not load reports. Make sure the dev server and PostgreSQL are running.")
    : "";

  const today = toDayKey(new Date());
  const overdue = data?.openDueDates.filter((due) => dayOf(due) < today).length ?? 0;

  if (loading && !data) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-5 lg:p-7">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Reports & Analytics</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Sprint progress, how fast work gets done, what is waiting, and who is working on it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TextField
            select
            size="small"
            label="Project"
            value={projectKey}
            onChange={(e) => {
              setProjectKey(e.target.value);
              setSprintId("");
            }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true, notched: true } }}
            sx={{ minWidth: 200 }}
          >
            {(!data || data.projects.length === 0) && (
              <MenuItem value="" disabled>
                {loading ? "Loading projects…" : "No projects"}
              </MenuItem>
            )}
            {data?.projects.map((p) => (
              <MenuItem key={p.id} value={p.key}>
                {p.name} ({p.key})
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Sprint"
            value={sprintId}
            onChange={(e) => setSprintId(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true, notched: true } }}
            sx={{ minWidth: 215 }}
          >
            {(!data || data.sprints.length === 0) && (
              <MenuItem value="" disabled>
                {loading ? "Loading sprints…" : "No sprints"}
              </MenuItem>
            )}
            {data?.sprints.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name} ({s.status})
              </MenuItem>
            ))}
          </TextField>

          {projectKey && (
            <a
              href={`/api/reports?projectKey=${projectKey}&format=csv`}
              className="btn-secondary py-1.5 text-xs"
            >
              <Download size={13} /> Export CSV
            </a>
          )}
        </div>
      </div>

      {error && <Alert severity="error">{error}</Alert>}

      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <StatBox label="Completion Rate" value={`${data.summary.completionRate}%`} sub={`${data.summary.done}/${data.summary.total} tickets`} icon={CheckCircle2} tone="emerald" />
          <StatBox label="Open Tickets" value={String(data.summary.open)} sub="Across active & backlog" icon={Layers} tone="blue" />
          <StatBox label="Blocked Tickets" value={String(data.summary.blocked)} sub="Needs immediate triage" icon={AlertOctagon} tone="red" />
          <StatBox label="Story Points Done" value={`${data.summary.donePoints}`} sub={`of ${data.summary.totalPoints} total pts`} icon={BarChart3} tone="indigo" />
          {describeRecent(data.recent).map(({ label, value, before }, i) => (
            <StatBox key={label} label={`${label} (30 days)`} value={value} sub={`${before} in the 30 days before`} icon={[CheckCircle2, Timer, Clock][i]} tone={(["emerald", "blue", "indigo"] as const)[i]} />
          ))}
          <StatBox label="Overdue Tickets" value={String(overdue)} sub="Open and past their due date" icon={CalendarClock} tone="red" />
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Burndown Chart */}
        <section className="card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                <TrendingDown size={15} className="text-brand-600" /> Sprint Burndown
              </h2>
              <p className="text-xs text-ink-muted">Ideal vs actual remaining story points</p>
            </div>
          </div>
          <div className="h-72 w-full">
            {data && data.burndown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.burndown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid var(--border)",
                      background: "var(--surface-elevated)",
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="ideal" name="Ideal Remaining" stroke="#97a4b6" strokeDasharray="5 5" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="actual" name="Actual Remaining" stroke="#1a6fbe" strokeWidth={2.5} dot={{ r: 3.5 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-ink-muted">
                Start a sprint with start &amp; end dates to track live burndown snapshots.
              </div>
            )}
          </div>
        </section>

        {/* Velocity (Points per Sprint) */}
        <section className="card p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-ink">Velocity (Points per Sprint)</h2>
            <p className="text-xs text-ink-muted">Committed vs completed story points</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.velocity || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    background: "var(--surface-elevated)",
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="committed" name="Committed" fill="#a5cbec" radius={[6, 6, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#1a6fbe" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Open Tickets Per Person */}
        <section className="card p-5 lg:col-span-7">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-ink">Open Tickets per Person</h2>
            <p className="text-xs text-ink-muted">Workload balance across teammates (hover for blocked &amp; done)</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.workload || []} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    background: "var(--surface-elevated)",
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="open" name="Open" fill="#1a6fbe" radius={[0, 6, 6, 0]} />
                <Bar dataKey="blocked" name="Blocked" fill="#d64545" radius={[0, 6, 6, 0]} />
                <Bar dataKey="done" name="Completed" fill="#1f9d6b" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Status Distribution Donut */}
        <section className="card p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-ink">Status Breakdown</h2>
            <p className="text-xs text-ink-muted">Tickets across custom workflow stages</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.statusBreakdown || []}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={3}
                >
                  {(data?.statusBreakdown || []).map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    background: "var(--surface-elevated)",
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {data && (
        <>
          <section className="card p-5">
            <h2 className="text-sm font-bold text-ink">Created and Completed per Week</h2>
            <p className="mb-4 text-xs text-ink-muted">Last 12 weeks. When more is created than completed, the backlog grows.</p>
            <WeeklyFlow flow={data.flow} />
          </section>
          <div className="grid gap-5 md:grid-cols-2">
            <Panel title="Open by priority">
              <BarList rows={data.openByPriority} hrefFor={(row) => `/search?projectKey=${projectKey}&priority=${row.id}&open=true`} empty="There are no open tickets." />
            </Panel>
            <Panel title="Open by type">
              <BarList rows={data.openByType} hrefFor={(row) => `/search?projectKey=${projectKey}&type=${row.id}&open=true`} empty="There are no open tickets." />
            </Panel>
            <Panel title="Age of open tickets" subtitle="Since they were created">
              <BarList rows={data.openAges} empty="There are no open tickets." />
            </Panel>
            <Panel title="Time logged per person" subtitle="Last 30 days" height={280}>
              <BarList rows={data.loggedByPerson} format={formatDuration} empty="Nobody logged time in the last 30 days." />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

const FLOW_WEEKS = 12;

function WeeklyFlow({ flow }: { flow: ReportData["flow"] }) {
  const thisWeek = startOfWeek(new Date(), { weekStartsOn: 1 });
  const weeks = Array.from({ length: FLOW_WEEKS }, (_, i) => {
    const start = subWeeks(thisWeek, FLOW_WEEKS - 1 - i);
    const end = addDays(start, 7);
    const count = (times: string[]) => times.filter((at) => new Date(at) >= start && new Date(at) < end).length;
    return { week: format(start, "MMM d"), created: count(flow.created), completed: count(flow.completed) };
  });
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={weeks} barGap={2}>
          <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.22)" />
          <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#64748b" }} />
          <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11, fill: "#64748b" }} />
          <Tooltip
            cursor={{ fill: "rgba(148,163,184,0.12)" }}
            labelFormatter={(week) => `Week of ${week}`}
            contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--surface-elevated)", fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="created" name="Created" fill="#1a6fbe" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="completed" name="Completed" fill="#1f9d6b" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function StatBox({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  tone: "emerald" | "blue" | "red" | "indigo";
}) {
  const tones = {
    emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
    blue: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400",
    red: "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400",
    indigo: "bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400",
  };
  return (
    <div className="card p-4 flex items-center justify-between">
      <div>
        <p className="text-xs font-medium text-ink-muted">{label}</p>
        <p className="mt-1 font-mono text-2xl font-bold text-ink">{value}</p>
        <p className="mt-0.5 text-[11px] text-ink-muted">{sub}</p>
      </div>
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}>
        <Icon size={20} />
      </div>
    </div>
  );
}
