"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  LinearProgress,
  Typography,
} from "@mui/material";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  Kanban,
  ListTodo,
  Plus,
  Rocket,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  Avatar,
  BlockedBadge,
  PriorityIcon,
  StatusPill,
  StoryPointsBadge,
  TypeIcon,
} from "@/components/ui/Badges";
import { formatRelativeTime, formatShortDate } from "@/lib/utils";
import type { SafeUser, TicketCardDTO } from "@/types";

interface DashboardData {
  stats: {
    totalProjects: number;
    openTickets: number;
    myOpenTickets: number;
    blockedTickets: number;
    doneTickets: number;
    unreadNotifications: number;
  };
  myTickets: TicketCardDTO[];
  blockedTickets: TicketCardDTO[];
  projects: Array<{
    id: string;
    key: string;
    name: string;
    description: string;
    color: string;
    lead: SafeUser;
    activeSprintName: string | null;
    totalTickets: number;
    doneTickets: number;
    blockedTickets: number;
    progressPct: number;
  }>;
  activeSprints: Array<{
    id: string;
    name: string;
    goal: string;
    endDate: string | null;
    project: { id: string; key: string; name: string; color: string };
    totalTickets: number;
    doneTickets: number;
    totalPoints: number;
    completedPoints: number;
    progressPct: number;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    field: string | null;
    oldValue: string | null;
    newValue: string | null;
    createdAt: string;
    actor: SafeUser;
    ticket: { id: string; key: string; title: string } | null;
    project: { key: string; name: string; color: string };
  }>;
}

export default function DashboardPage() {
  const { user, openTicket, openCreateTicket, ticketRefreshToken } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, ticketRefreshToken]);

  if (loading) {
    return (
      <Box sx={{ display: "flex", height: "60vh", alignItems: "center", justifyContent: "center" }}>
        <CircularProgress />
      </Box>
    );
  }

  const firstName = user?.name?.split(" ")[0] || "Team";

  return (
    <Box sx={{ maxWidth: 1280, mx: "auto", p: { xs: 2.5, lg: 3.5 }, display: "flex", flexDirection: "column", gap: 3 }}>
      {/* Header */}
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Chip
            size="small"
            color="secondary"
            variant="outlined"
            icon={<Sparkles size={12} style={{ marginLeft: 6 }} />}
            label="Pycube Command Center"
            sx={{ height: 22, fontSize: "0.68rem", mb: 1 }}
          />
          <Typography variant="h5" color="text.primary" sx={{ fontWeight: 700 }}>
            Good to see you, {firstName}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Here&apos;s what needs your attention across PyTicket projects today.
          </Typography>
        </Box>

        <Box sx={{ display: "flex", gap: 1.25 }}>
          <Button component={Link} href="/reports" variant="outlined" size="small">
            View Reports
          </Button>
          {user?.role !== "VIEWER" && (
            <Button variant="contained" size="small" startIcon={<Plus size={15} />} onClick={() => openCreateTicket()}>
              New Ticket
            </Button>
          )}
        </Box>
      </Box>

      {/* KPI Strip */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", lg: "repeat(4, 1fr)" }, gap: 2 }}>
        <KpiCard label="My Open Tickets" value={data?.stats.myOpenTickets ?? 0} icon={ListTodo} tone="#1a6fbe" bg="#eaf3fb" href="/search?mine=true&open=true" />
        <KpiCard label="Blocked Right Now" value={data?.stats.blockedTickets ?? 0} icon={AlertOctagon} tone="#d64545" bg="#fcebeb" href="/search?blocked=true" />
        <KpiCard label="Active Projects" value={data?.stats.totalProjects ?? 0} icon={FolderKanban} tone="#0e9cb0" bg="#e5f8fa" href="/projects" />
        <KpiCard label="Completed Tickets" value={data?.stats.doneTickets ?? 0} icon={CheckCircle2} tone="#1f9d6b" bg="#e6f6ee" href="/reports" />
      </Box>

      {/* Active Sprints */}
      {data && data.activeSprints.length > 0 && (
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
            <Rocket size={16} className="text-[#1a6fbe]" /> Active Sprints
          </Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
            {data.activeSprints.map((sprint) => (
              <Card key={sprint.id}>
                <CardContent sx={{ p: 2.25, "&:last-child": { pb: 2.25 } }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Box sx={{ width: 9, height: 9, borderRadius: "2px", bgcolor: sprint.project.color }} />
                        <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem", fontWeight: 700, color: "text.secondary" }}>
                          {sprint.project.key}
                        </Typography>
                        <Chip size="small" color="success" label="Active" sx={{ height: 18, fontSize: "0.62rem" }} />
                      </Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 0.75 }}>
                        {sprint.name}
                      </Typography>
                      {sprint.goal && (
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block", mt: 0.25 }}>
                          {sprint.goal}
                        </Typography>
                      )}
                    </Box>
                    <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                      <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "1.15rem", fontWeight: 800, color: "primary.main" }}>
                        {sprint.progressPct}%
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {sprint.completedPoints}/{sprint.totalPoints} pts
                      </Typography>
                    </Box>
                  </Box>

                  <LinearProgress
                    variant="determinate"
                    value={sprint.progressPct}
                    sx={{ mt: 1.75, height: 7 }}
                  />

                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 1.5, fontSize: "0.74rem", color: "text.secondary" }}>
                    <span>
                      {sprint.doneTickets} of {sprint.totalTickets} tickets done · ends {formatShortDate(sprint.endDate)}
                    </span>
                    <Box sx={{ display: "flex", gap: 1 }}>
                      <Button component={Link} href={`/projects/${sprint.project.key}/board`} size="small" startIcon={<Kanban size={13} />} sx={{ py: 0.25, px: 1, fontSize: "0.72rem" }}>
                        Board
                      </Button>
                      <Button component={Link} href={`/projects/${sprint.project.key}/backlog`} size="small" color="inherit" sx={{ py: 0.25, px: 1, fontSize: "0.72rem" }}>
                        Backlog
                      </Button>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            ))}
          </Box>
        </Box>
      )}

      {/* Main Split Grid */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "7fr 5fr" }, gap: 3 }}>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {data && data.blockedTickets.length > 0 && (
            <Card sx={{ borderColor: "#f7cccc" }}>
              <Alert
                severity="error"
                sx={{ borderRadius: 0, borderBottom: 1, borderColor: "divider", fontWeight: 700 }}
                action={
                  <Button component={Link} href="/search?blocked=true" color="error" size="small">
                    View all
                  </Button>
                }
              >
                {data.blockedTickets.length} Blocked Ticket{data.blockedTickets.length === 1 ? "" : "s"} Need Attention
              </Alert>
              <Divider />
              {data.blockedTickets.map((t, idx) => (
                <React.Fragment key={t.id}>
                  {idx > 0 && <Divider />}
                  <button
                    type="button"
                    onClick={() => openTicket(t.key)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-muted/60"
                  >
                    <TypeIcon type={t.type} />
                    <span className="font-mono text-xs font-semibold text-ink-muted shrink-0">{t.key}</span>
                    <span className="flex-1 truncate text-[13px] font-medium text-ink">{t.title}</span>
                    <BlockedBadge blockers={t.blockers} compact />
                  </button>
                </React.Fragment>
              ))}
            </Card>
          )}

          <Card>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2.25, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Assigned to Me</Typography>
              <Button component={Link} href="/search?mine=true&open=true" size="small" endIcon={<ArrowRight size={13} />}>
                See all
              </Button>
            </Box>
            {data?.myTickets.map((t, idx) => (
              <React.Fragment key={t.id}>
                {idx > 0 && <Divider />}
                <button
                  type="button"
                  onClick={() => openTicket(t.key)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-muted/60"
                >
                  <TypeIcon type={t.type} />
                  <span className="font-mono text-xs font-semibold text-ink-muted shrink-0">{t.key}</span>
                  <span className="flex-1 truncate text-[13px] font-medium text-ink">{t.title}</span>
                  {t.isBlocked && <BlockedBadge compact />}
                  <PriorityIcon priority={t.priority} />
                  <StoryPointsBadge points={t.storyPoints} />
                  <StatusPill name={t.status.name} color={t.status.color} />
                </button>
              </React.Fragment>
            ))}
            {(!data || data.myTickets.length === 0) && (
              <Typography align="center" variant="caption" color="text.secondary" sx={{ display: "block", py: 4 }}>
                You&apos;re all caught up! No open tickets assigned to you.
              </Typography>
            )}
          </Card>
        </Box>

        <Card sx={{ alignSelf: "start" }}>
          <Box sx={{ px: 2.25, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Recent Team Activity</Typography>
          </Box>
          {data?.recentActivity.map((act, idx) => (
            <React.Fragment key={act.id}>
              {idx > 0 && <Divider />}
              <Box sx={{ display: "flex", gap: 1.5, px: 2.25, py: 1.5, fontSize: "0.76rem" }}>
                <Avatar name={act.actor.name} color={act.actor.avatarColor} size="sm" />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <span className="font-semibold text-ink">{act.actor.name}</span>{" "}
                  <span className="text-ink-secondary">
                    {act.action === "STATUS_CHANGED" && "moved "}
                    {act.action === "TICKET_CREATED" && "created "}
                    {act.action === "COMMENT_ADDED" && "commented on "}
                    {act.action === "LINK_ADDED" && "linked "}
                    {act.action === "FIELD_UPDATED" && `updated ${act.field} on `}
                    {act.action === "RELEASE_SHIPPED" && "shipped release "}
                    {act.action === "SPRINT_COMPLETED" && "completed sprint "}
                  </span>
                  {act.ticket && (
                    <button
                      type="button"
                      onClick={() => openTicket(act.ticket!.key)}
                      className="font-mono font-semibold text-[#1a6fbe] hover:underline dark:text-[#6face0]"
                    >
                      {act.ticket.key}
                    </button>
                  )}
                  {act.newValue && (
                    <span className="ml-1 text-ink-muted">
                      → <strong className="text-ink">{act.newValue}</strong>
                    </span>
                  )}
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                    {formatRelativeTime(act.createdAt)} · {act.project.name}
                  </Typography>
                </Box>
              </Box>
            </React.Fragment>
          ))}
        </Card>
      </Box>
    </Box>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  bg,
  href,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  tone: string;
  bg: string;
  href: string;
}) {
  return (
    <Card
      component={Link}
      href={href}
      sx={{
        textDecoration: "none",
        "&:hover": {
          borderColor: tone,
          boxShadow: "0 4px 12px rgba(10,37,64,0.1)",
        },
      }}
    >
      <CardContent sx={{ p: 2, "&:last-child": { pb: 2 }, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {label}
          </Typography>
          <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "1.6rem", fontWeight: 700, color: "text.primary", lineHeight: 1.25, mt: 0.35 }}>
            {value}
          </Typography>
        </Box>
        <Box
          sx={{
            width: 42,
            height: 42,
            borderRadius: "10px",
            bgcolor: bg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Icon size={20} style={{ color: tone }} />
        </Box>
      </CardContent>
    </Card>
  );
}
