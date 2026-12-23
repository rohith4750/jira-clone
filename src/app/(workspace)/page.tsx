"use client";

import React from "react";
import Link from "next/link";
import { Box, Button, Card, LinearProgress, Skeleton, Typography } from "@mui/material";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import {
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Clock,
  FolderKanban,
  History,
  ListTodo,
  Plus,
} from "lucide-react";
import { useGetDashboardQuery } from "@/frontend/api/services/workspace-api";
import { useAppActions, useCanCreateTickets, useCurrentUser } from "@/frontend/store/hooks";
import { PriorityBreakdown, StatusBreakdown, TicketFlow } from "@/frontend/components/dashboard/OverviewCharts";
import { BarList, RecentSummary } from "@/frontend/components/dashboard/MetricParts";
import { EmptyPanel, Panel } from "@/frontend/components/dashboard/Panel";
import {
  Avatar,
  BlockedBadge,
  PriorityIcon,
  StatusPill,
  StoryPointsBadge,
  TypeIcon,
} from "@/frontend/components/ui/Badges";
import { dayOf, toDayKey } from "@/frontend/lib/calendar";
import type { DashboardData } from "@/shared/types/api";
import { cn, formatRelativeTime } from "@/shared/utils";

const THREE_COLUMNS = { display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "repeat(3, minmax(0, 1fr))" }, gap: 2 };
const KPI_COLUMNS = { display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)", xl: "repeat(6, 1fr)" }, gap: 2 };
const LIST_HEIGHT = 360;
const ROW = "flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-muted/60";

export default function DashboardPage() {
  const { user } = useCurrentUser();
  const canCreate = useCanCreateTickets();
  const { openCreateTicket } = useAppActions();
  const { data, isLoading } = useGetDashboardQuery();
  const firstName = user?.name?.split(" ")[0] || "there";

  return (
    <Box sx={{ maxWidth: 1680, mx: "auto", p: { xs: 2, lg: 3 }, display: "flex", flexDirection: "column", gap: 2 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography component="h1" variant="h5" color="text.primary" sx={{ fontWeight: 700 }}>
            Welcome back, {firstName}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {format(new Date(), "EEEE, MMMM d")} · What needs attention across your projects
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1.25 }}>
          <Button component={Link} href="/reports" variant="outlined" size="small">
            View Reports
          </Button>
          {canCreate && (
            <Button variant="contained" size="small" startIcon={<Plus size={15} />} onClick={() => openCreateTicket()}>
              New Ticket
            </Button>
          )}
        </Box>
      </Box>

      {data ? (
        <Overview data={data} />
      ) : isLoading ? (
        <OverviewSkeleton />
      ) : (
        <Card>
          <EmptyPanel icon={AlertOctagon}>The overview couldn&apos;t be loaded. Try again in a moment.</EmptyPanel>
        </Card>
      )}
    </Box>
  );
}

function Overview({ data }: { data: DashboardData }) {
  const { openTicket } = useAppActions();
  const { stats } = data;
  const today = toDayKey(new Date());
  const weekAhead = toDayKey(addDays(new Date(), 7));
  const due = data.dueTickets
    .map((t) => ({ ...t, day: dayOf(t.dueDate) }))
    .filter((t) => t.day <= weekAhead);
  const overdueCount = due.filter((t) => t.day < today).length;

  return (
    <>
      <Box sx={KPI_COLUMNS}>
        <KpiCard label="My open" value={stats.myOpenTickets} icon={ListTodo} tone="#1a6fbe" href="/search?mine=true&open=true" />
        <KpiCard label="All open" value={stats.openTickets} icon={CircleDot} tone="#0e9cb0" href="/search?open=true" />
        <KpiCard label="Blocked" value={stats.blockedTickets} icon={AlertOctagon} tone="#d64545" href="/search?blocked=true" />
        <KpiCard label="Overdue" value={overdueCount} icon={Clock} tone="#d97706" href="#due-dates" />
        <KpiCard label="Completed" value={stats.doneTickets} icon={CheckCircle2} tone="#1f9d6b" href="/reports" />
        <KpiCard label="Projects" value={stats.totalProjects} icon={FolderKanban} tone="#7c5cd6" href="/projects" />
      </Box>

      <Box sx={THREE_COLUMNS}>
        <Panel title="Ticket status">
          <StatusBreakdown stats={stats} />
        </Panel>
        <Panel title="Created and completed" subtitle="Last 14 days">
          <TicketFlow flow={data.flow} />
        </Panel>
        <Panel title="Open by priority">
          <PriorityBreakdown counts={data.openByPriority} unassigned={stats.unassignedTickets} />
        </Panel>
      </Box>

      <Box sx={THREE_COLUMNS}>
        <Panel title="Last 30 days">
          <RecentSummary recent={data.recent} />
        </Panel>
        <Panel title="Age of open tickets" subtitle="Since they were created">
          <BarList rows={data.openAges} empty="There are no open tickets." />
        </Panel>
        <Panel title="Open tickets per person" subtitle="Busiest first">
          <BarList rows={data.openByPerson} hrefFor={(row) => `/search?assigneeId=${row.id}&open=true`} empty="No open ticket is assigned to anyone." />
        </Panel>
      </Box>

      {data.activeSprints.length > 0 && (
        <Box component="section" aria-label="Active sprints">
          <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 700, mt: 0.5, mb: 1 }}>
            Active sprints
          </Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 2 }}>
            {data.activeSprints.map((sprint) => (
              <SprintCard key={sprint.id} sprint={sprint} />
            ))}
          </Box>
        </Box>
      )}

      <Box sx={THREE_COLUMNS}>
        <Panel title="Assigned to me" count={stats.myOpenTickets} href="/search?mine=true&open=true" wide height={LIST_HEIGHT}>
          {data.myTickets.length === 0 && (
            <EmptyPanel icon={CheckCircle2}>You&apos;re all caught up. No open tickets are assigned to you.</EmptyPanel>
          )}
          <div className="divide-y divide-border">
            {data.myTickets.map((t) => (
              <button key={t.id} type="button" onClick={() => openTicket(t.key)} className={ROW}>
                <TypeIcon type={t.type} />
                <TicketKey>{t.key}</TicketKey>
                <TicketTitle>{t.title}</TicketTitle>
                {t.isBlocked && <BlockedBadge compact />}
                <PriorityIcon priority={t.priority} />
                <span className="hidden sm:inline-flex">
                  <StoryPointsBadge points={t.storyPoints} />
                </span>
                <span className="hidden sm:inline-flex">
                  <StatusPill name={t.status.name} color={t.status.color} />
                </span>
              </button>
            ))}
          </div>
        </Panel>

        <Box id="due-dates" sx={{ minWidth: 0, scrollMarginTop: 16 }}>
          <Panel title="Due dates" count={due.length} subtitle="Overdue and next 7 days" height={LIST_HEIGHT}>
            {due.length === 0 && <EmptyPanel icon={CalendarClock}>Nothing is overdue or due in the next 7 days.</EmptyPanel>}
            <div className="divide-y divide-border">
              {due.map((t) => (
                <button key={t.id} type="button" onClick={() => openTicket(t.key)} className={ROW}>
                  <TypeIcon type={t.type} />
                  <TicketKey>{t.key}</TicketKey>
                  <TicketTitle>{t.title}</TicketTitle>
                  <DueLabel day={t.day} today={today} />
                </button>
              ))}
            </div>
          </Panel>
        </Box>
      </Box>

      <Box sx={THREE_COLUMNS}>
        <Panel title="Project progress" href="/projects" height={LIST_HEIGHT}>
          {data.projects.length === 0 && <EmptyPanel icon={FolderKanban}>There are no projects yet.</EmptyPanel>}
          <div className="divide-y divide-border">
            {data.projects.map((p) => (
              <Link key={p.id} href={`/projects/${p.key}/board`} className="block px-4 py-3 transition hover:bg-surface-muted/60">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: p.color }} />
                  <TicketTitle>{p.name}</TicketTitle>
                  <span className="text-xs font-semibold text-ink">{p.progressPct}%</span>
                </span>
                <LinearProgress
                  variant="determinate"
                  value={p.progressPct}
                  aria-label={`${p.name} progress`}
                  sx={{ my: 1, height: 6 }}
                />
                <span className="flex justify-between gap-2 text-[11px] text-ink-muted">
                  <span className="truncate">
                    {p.doneTickets} of {p.totalTickets} done · {p.activeSprintName ?? "No active sprint"}
                  </span>
                  {p.blockedTickets > 0 && (
                    <span className="flex shrink-0 items-center gap-1 font-semibold text-ink-secondary">
                      <AlertOctagon size={11} className="text-[#d64545]" /> {p.blockedTickets} blocked
                    </span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        </Panel>

        <Panel title="Blocked tickets" count={stats.blockedTickets} href="/search?blocked=true" height={LIST_HEIGHT}>
          {data.blockedTickets.length === 0 && <EmptyPanel icon={CheckCircle2}>Nothing is blocked right now.</EmptyPanel>}
          <div className="divide-y divide-border">
            {data.blockedTickets.map((t) => (
              <button key={t.id} type="button" onClick={() => openTicket(t.key)} className={ROW}>
                <TypeIcon type={t.type} />
                <span className="min-w-0 flex-1">
                  <span className="flex gap-2">
                    <TicketKey>{t.key}</TicketKey>
                    <TicketTitle>{t.title}</TicketTitle>
                  </span>
                  {t.blockers.length > 0 && (
                    <span className="mt-0.5 block truncate text-[11px] text-ink-muted">
                      Waiting on {t.blockers.map((b) => b.key).join(", ")}
                    </span>
                  )}
                </span>
                <PriorityIcon priority={t.priority} />
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Recent activity" height={LIST_HEIGHT}>
          {data.recentActivity.length === 0 && <EmptyPanel icon={History}>No activity yet.</EmptyPanel>}
          <div className="divide-y divide-border">
            {data.recentActivity.map((act) => (
              <ActivityRow key={act.id} act={act} />
            ))}
          </div>
        </Panel>
      </Box>
    </>
  );
}

function TicketKey({ children }: { children: React.ReactNode }) {
  return <span className="shrink-0 font-mono text-xs font-semibold text-ink-muted">{children}</span>;
}

function TicketTitle({ children }: { children: React.ReactNode }) {
  return <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{children}</span>;
}

function DueLabel({ day, today }: { day: string; today: string }) {
  const days = differenceInCalendarDays(parseISO(day), parseISO(today));
  const text = days < 0 ? `${-days}d overdue` : days === 0 ? "Today" : days === 1 ? "Tomorrow" : format(parseISO(day), "EEE, MMM d");
  return (
    <span
      className={cn(
        "shrink-0 whitespace-nowrap text-[11px] font-semibold",
        days < 0 ? "text-[#b83434] dark:text-[#f7cccc]" : days <= 1 ? "text-[#8a6104] dark:text-[#f7e2b0]" : "text-ink-muted"
      )}
    >
      {text}
    </span>
  );
}

function sprintTimeLeft(endDate: string | null): string {
  if (!endDate) return "No end date";
  const days = differenceInCalendarDays(parseISO(dayOf(endDate)), new Date());
  if (days < 0) return `Ended ${-days}d ago`;
  if (days === 0) return "Ends today";
  return `${days} day${days === 1 ? "" : "s"} left`;
}

function SprintCard({ sprint }: { sprint: DashboardData["activeSprints"][number] }) {
  return (
    <Card
      component={Link}
      href={`/projects/${sprint.project.key}/board`}
      sx={{ display: "block", p: 2, minWidth: 0, textDecoration: "none", "&:hover": { borderColor: "primary.main" } }}
    >
      <div className="flex items-center gap-2 text-[11px] text-ink-muted">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: sprint.project.color }} />
        <span className="font-mono font-semibold">{sprint.project.key}</span>
        <span className="ml-auto font-semibold">{sprintTimeLeft(sprint.endDate)}</span>
      </div>
      <div className="mt-1.5 flex items-baseline gap-3">
        <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{sprint.name}</span>
        <span className="text-base font-bold text-ink">{sprint.progressPct}%</span>
      </div>
      <p className="truncate text-xs text-ink-muted">{sprint.goal || "No sprint goal"}</p>
      <LinearProgress variant="determinate" value={sprint.progressPct} aria-label={`${sprint.name} progress`} sx={{ my: 1.25, height: 6 }} />
      <div className="flex justify-between text-[11px] text-ink-muted">
        <span>
          {sprint.doneTickets} of {sprint.totalTickets} tickets
        </span>
        <span>
          {sprint.completedPoints} of {sprint.totalPoints} points
        </span>
      </div>
    </Card>
  );
}

const ACTIVITY_VERBS: Record<string, string> = {
  STATUS_CHANGED: "moved",
  TICKET_CREATED: "created",
  COMMENT_ADDED: "commented on",
  LINK_ADDED: "linked",
  RELEASE_SHIPPED: "shipped release",
  SPRINT_COMPLETED: "completed sprint",
};

function ActivityRow({ act }: { act: DashboardData["recentActivity"][number] }) {
  const { openTicket } = useAppActions();
  const verb = act.action === "FIELD_UPDATED" ? `updated ${act.field} on` : ACTIVITY_VERBS[act.action] ?? "updated";
  return (
    <div className="flex gap-3 px-4 py-2.5 text-xs">
      <Avatar name={act.actor.name} color={act.actor.avatarColor} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words text-ink-secondary">
          <span className="font-semibold text-ink">{act.actor.name}</span> {verb}{" "}
          {act.ticket && (
            <button
              type="button"
              onClick={() => openTicket(act.ticket!.key)}
              className="font-mono font-semibold text-[#1a6fbe] hover:underline dark:text-[#6face0]"
            >
              {act.ticket.key}
            </button>
          )}
          {act.newValue && <span className="text-ink"> → {act.newValue}</span>}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-ink-muted">
          {formatRelativeTime(act.createdAt)} · {act.project.name}
        </p>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  href,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ size?: number }>;
  tone: string;
  href: string;
}) {
  return (
    <Card
      component={Link}
      href={href}
      sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 1.75, minWidth: 0, textDecoration: "none", "&:hover": { borderColor: tone } }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          width: 38,
          height: 38,
          borderRadius: "10px",
          color: tone,
          bgcolor: `${tone}1f`,
        }}
      >
        <Icon size={19} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography color="text.primary" sx={{ fontSize: "1.4rem", fontWeight: 700, lineHeight: 1.2 }}>
          {value}
        </Typography>
        <Typography noWrap color="text.secondary" sx={{ fontSize: "0.75rem", fontWeight: 500 }}>
          {label}
        </Typography>
      </Box>
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <Box sx={KPI_COLUMNS}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} variant="rounded" height={70} />
        ))}
      </Box>
      <Box sx={THREE_COLUMNS}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} variant="rounded" height={260} />
        ))}
      </Box>
      <Skeleton variant="rounded" height={LIST_HEIGHT} />
    </>
  );
}
