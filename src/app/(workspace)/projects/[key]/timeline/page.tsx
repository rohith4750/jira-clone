"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { addDays, differenceInCalendarDays, format, max as dateMax, min as dateMin, startOfDay, subDays } from "date-fns";
import {
  Box,
  Card,
  Chip,
  CircularProgress,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { AlertOctagon, CalendarRange, Rocket, Tag, Zap } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ProjectHeader } from "@/components/projects/ProjectHeader";
import { AvatarStack, TypeIcon } from "@/components/ui/Badges";
import type { ReleaseDTO, SprintDTO, TicketCardDTO } from "@/types";

interface ProjectInfo {
  id: string;
  key: string;
  name: string;
  color: string;
  description: string;
}

export default function TimelinePage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { openTicket, ticketRefreshToken } = useApp();

  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [sprints, setSprints] = useState<SprintDTO[]>([]);
  const [releases, setReleases] = useState<ReleaseDTO[]>([]);
  const [tickets, setTickets] = useState<TicketCardDTO[]>([]);
  const [zoom, setZoom] = useState<"week" | "month">("week");
  const [showReleases, setShowReleases] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [pRes, sRes, rRes, tRes] = await Promise.all([
        fetch(`/api/projects/${projectKey}`, { cache: "no-store" }),
        fetch(`/api/projects/${projectKey}/sprints`, { cache: "no-store" }),
        fetch(`/api/projects/${projectKey}/releases`, { cache: "no-store" }),
        fetch(`/api/tickets?projectKey=${projectKey}`, { cache: "no-store" }),
      ]);
      if (pRes.ok) setProject((await pRes.json()).project);
      if (sRes.ok) setSprints((await sRes.json()).sprints || []);
      if (rRes.ok) setReleases((await rRes.json()).releases || []);
      if (tRes.ok) setTickets((await tRes.json()).tickets || []);
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    loadData();
  }, [loadData, ticketRefreshToken]);

  const today = useMemo(() => startOfDay(new Date()), []);

  const { rangeStart, rangeEnd, totalDays } = useMemo(() => {
    const dates: Date[] = [subDays(today, 14), addDays(today, 35)];
    for (const s of sprints) {
      if (s.startDate) dates.push(startOfDay(new Date(s.startDate)));
      if (s.endDate) dates.push(startOfDay(new Date(s.endDate)));
    }
    for (const r of releases) {
      if (r.releaseDate) dates.push(startOfDay(new Date(r.releaseDate)));
    }
    for (const t of tickets) {
      if (t.dueDate) dates.push(startOfDay(new Date(t.dueDate)));
    }
    const start = subDays(dateMin(dates), 4);
    const end = addDays(dateMax(dates), 7);
    return {
      rangeStart: start,
      rangeEnd: end,
      totalDays: Math.max(28, differenceInCalendarDays(end, start) + 1),
    };
  }, [sprints, releases, tickets, today]);

  const dayWidth = zoom === "week" ? 32 : 16;
  const chartWidth = totalDays * dayWidth;
  const todayOffset = differenceInCalendarDays(today, rangeStart) * dayWidth;

  const ticks = useMemo(() => {
    const step = zoom === "week" ? 7 : 14;
    const arr: Array<{ label: string; left: number }> = [];
    for (let i = 0; i < totalDays; i += step) {
      arr.push({
        label: format(addDays(rangeStart, i), zoom === "week" ? "MMM d" : "MMM d"),
        left: i * dayWidth,
      });
    }
    return arr;
  }, [rangeStart, totalDays, zoom, dayWidth]);

  const barCoords = (startIso: string | null | undefined, endIso: string | null | undefined, fallbackStart?: Date, fallbackDays = 7) => {
    const s = startIso ? startOfDay(new Date(startIso)) : fallbackStart ?? today;
    const e = endIso ? startOfDay(new Date(endIso)) : addDays(s, fallbackDays);
    const safeEnd = e < s ? s : e;
    const left = Math.max(0, differenceInCalendarDays(s, rangeStart) * dayWidth);
    const width = Math.max(dayWidth * 1.4, (differenceInCalendarDays(safeEnd, s) + 1) * dayWidth);
    return { left, width, start: s, end: safeEnd };
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", height: "70vh", alignItems: "center", justifyContent: "center" }}>
        <CircularProgress />
      </Box>
    );
  }
  if (!project) return <Box sx={{ p: 6, textAlign: "center" }}>Project not found.</Box>;

  const datedTickets = tickets.filter((t) => t.type !== "SUBTASK" && (t.dueDate || t.sprintId || t.type === "EPIC"));
  void rangeEnd;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: "100%" }}>
      <ProjectHeader
        projectKey={project.key}
        projectName={project.name}
        projectColor={project.color}
        description={project.description}
        actions={
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Chip
              size="small"
              icon={<Tag size={12} style={{ marginLeft: 6 }} />}
              label={showReleases ? "Releases On" : "Releases Off"}
              color={showReleases ? "secondary" : "default"}
              variant={showReleases ? "filled" : "outlined"}
              onClick={() => setShowReleases((v) => !v)}
              sx={{ height: 32, cursor: "pointer" }}
            />
            <ToggleButtonGroup
              size="small"
              exclusive
              value={zoom}
              onChange={(_, v) => v && setZoom(v)}
              sx={{ height: 32 }}
            >
              <ToggleButton value="week" sx={{ textTransform: "none", px: 1.5, fontSize: "0.75rem" }}>
                Week
              </ToggleButton>
              <ToggleButton value="month" sx={{ textTransform: "none", px: 1.5, fontSize: "0.75rem" }}>
                Month
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        }
      />

      <Box sx={{ p: { xs: 2, lg: 3 }, flex: 1 }}>
        <Card sx={{ overflow: "hidden" }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2.5, py: 1.5, borderBottom: 1, borderColor: "divider" }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <CalendarRange size={16} className="text-[#1a6fbe]" />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Roadmap &amp; Timeline
              </Typography>
              <Chip size="small" label={`${sprints.length} sprints · ${datedTickets.length} items`} sx={{ height: 20, fontSize: "0.66rem" }} />
            </Box>
            <Typography variant="caption" color="text.secondary">
              Today: <strong>{format(today, "MMM d, yyyy")}</strong> · Click any bar to open details
            </Typography>
          </Box>

          <Box sx={{ overflowX: "auto", position: "relative" }}>
            <Box sx={{ minWidth: 280 + chartWidth }}>
              {/* Timeline Header */}
              <Box sx={{ display: "flex", borderBottom: 1, borderColor: "divider", bgcolor: "action.hover", position: "sticky", top: 0, zIndex: 2 }}>
                <Box sx={{ width: 280, flexShrink: 0, px: 2, py: 1.25, borderRight: 1, borderColor: "divider", fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "text.secondary" }}>
                  Work Item / Sprint
                </Box>
                <Box sx={{ position: "relative", width: chartWidth, height: 34, flexShrink: 0 }}>
                  {ticks.map((tk) => (
                    <Box
                      key={tk.left}
                      sx={{
                        position: "absolute",
                        left: tk.left,
                        top: 0,
                        bottom: 0,
                        borderLeft: 1,
                        borderColor: "divider",
                        pl: 0.75,
                        display: "flex",
                        alignItems: "center",
                        fontFamily: "var(--font-mono)",
                        fontSize: "0.65rem",
                        color: "text.secondary",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {tk.label}
                    </Box>
                  ))}
                  {/* Release Diamonds */}
                  {showReleases &&
                    releases
                      .filter((r) => r.releaseDate)
                      .map((r) => {
                        const x = differenceInCalendarDays(startOfDay(new Date(r.releaseDate!)), rangeStart) * dayWidth;
                        return (
                          <Tooltip key={r.id} title={`Release ${r.name} (${format(new Date(r.releaseDate!), "MMM d, yyyy")}) — ${r.status}`} arrow>
                            <Box
                              sx={{
                                position: "absolute",
                                left: x - 6,
                                top: 11,
                                width: 12,
                                height: 12,
                                bgcolor: r.status === "RELEASED" ? "#1f9d6b" : "#0e9cb0",
                                transform: "rotate(45deg)",
                                border: "2px solid #fff",
                                boxShadow: "0 1px 4px rgba(10,37,64,0.3)",
                                zIndex: 5,
                                cursor: "pointer",
                              }}
                            />
                          </Tooltip>
                        );
                      })}
                </Box>
              </Box>

              {/* Sprints Section */}
              {sprints.map((sp) => {
                const { left, width } = barCoords(sp.startDate, sp.endDate, today, 14);
                const pct = sp.stats && sp.stats.totalPoints > 0 ? Math.round((sp.stats.completedPoints / sp.stats.totalPoints) * 100) : 0;
                const spColor = sp.status === "COMPLETED" ? "#1f9d6b" : sp.status === "ACTIVE" ? "#1a6fbe" : "#66758c";

                return (
                  <Box key={sp.id} sx={{ display: "flex", borderBottom: 1, borderColor: "divider", "&:hover": { bgcolor: "action.hover" } }}>
                    <Box sx={{ width: 280, flexShrink: 0, px: 2, py: 1.25, borderRight: 1, borderColor: "divider", display: "flex", alignItems: "center", gap: 1 }}>
                      <Rocket size={14} style={{ color: spColor, flexShrink: 0 }} />
                      <Typography noWrap sx={{ fontSize: "0.78rem", fontWeight: 700, flex: 1 }}>
                        {sp.name}
                      </Typography>
                      <Chip size="small" label={`${pct}%`} sx={{ height: 18, fontSize: "0.62rem", fontFamily: "var(--font-mono)" }} />
                    </Box>
                    <Box sx={{ position: "relative", width: chartWidth, height: 42, flexShrink: 0 }}>
                      <TodayLine left={todayOffset} />
                      <Tooltip title={`${sp.name} · ${sp.status} · ${pct}% complete`} arrow>
                        <Box
                          sx={{
                            position: "absolute",
                            left,
                            top: 8,
                            width,
                            height: 26,
                            borderRadius: "6px",
                            bgcolor: `${spColor}22`,
                            border: `1.5px solid ${spColor}`,
                            overflow: "hidden",
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          <Box sx={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pct}%`, bgcolor: `${spColor}40` }} />
                          <Typography noWrap sx={{ position: "relative", zIndex: 1, px: 1, fontSize: "0.68rem", fontWeight: 700, color: spColor }}>
                            {sp.name} ({sp.stats?.done ?? 0}/{sp.stats?.total ?? 0})
                          </Typography>
                        </Box>
                      </Tooltip>
                    </Box>
                  </Box>
                );
              })}

              {/* Tickets & Epics Bars */}
              {datedTickets.map((t) => {
                const sprintMatch = sprints.find((s) => s.id === t.sprintId);
                const startFallback = t.dueDate
                  ? subDays(new Date(t.dueDate), t.type === "EPIC" ? 21 : 6)
                  : sprintMatch?.startDate
                  ? new Date(sprintMatch.startDate)
                  : today;
                const endTarget = t.dueDate || sprintMatch?.endDate || addDays(startFallback, 7).toISOString();
                const { left, width } = barCoords(
                  t.type === "EPIC" ? t.createdAt : startFallback.toISOString(),
                  endTarget
                );
                const barColor = t.isBlocked ? "#d64545" : t.type === "EPIC" ? "#7c3aed" : t.status.color;

                return (
                  <Box key={t.id} sx={{ display: "flex", borderBottom: 1, borderColor: "divider", "&:hover": { bgcolor: "action.hover" } }}>
                    <button
                      type="button"
                      onClick={() => openTicket(t.key)}
                      className="flex w-[280px] shrink-0 items-center gap-2 border-r border-border px-4 py-2 text-left transition hover:text-[#1a6fbe]"
                    >
                      <TypeIcon type={t.type} size={13} />
                      <span className="font-mono text-[11px] font-semibold text-ink-muted shrink-0">{t.key}</span>
                      <span className="truncate text-[12px] font-medium flex-1">{t.title}</span>
                      {t.isBlocked && <AlertOctagon size={12} className="text-[#d64545] shrink-0" />}
                    </button>
                    <Box sx={{ position: "relative", width: chartWidth, height: 38, flexShrink: 0 }}>
                      <TodayLine left={todayOffset} />
                      <Tooltip title={`${t.key}: ${t.title} · ${t.status.name}${t.isBlocked ? " (BLOCKED)" : ""}`} arrow>
                        <Box
                          onClick={() => openTicket(t.key)}
                          sx={{
                            position: "absolute",
                            left,
                            top: 8,
                            width,
                            height: 22,
                            borderRadius: "5px",
                            bgcolor: barColor,
                            color: "#fff",
                            px: 0.75,
                            display: "flex",
                            alignItems: "center",
                            gap: 0.75,
                            cursor: "pointer",
                            boxShadow: "0 1px 3px rgba(10,37,64,0.2)",
                            transition: "transform 120ms ease, opacity 120ms ease",
                            "&:hover": { opacity: 0.92, transform: "translateY(-1px)" },
                          }}
                        >
                          {t.type === "EPIC" && <Zap size={10} />}
                          <Typography noWrap sx={{ fontSize: "0.66rem", fontWeight: 600, flex: 1 }}>
                            {t.key} · {t.title}
                          </Typography>
                          <Box sx={{ display: { xs: "none", sm: "flex" }, transform: "scale(0.72)", transformOrigin: "right center" }}>
                            <AvatarStack
                              users={
                                t.assignees && t.assignees.length > 0
                                  ? t.assignees.map((a) => a.user)
                                  : t.assignee
                                  ? [t.assignee]
                                  : []
                              }
                              size="xs"
                              max={2}
                            />
                          </Box>
                        </Box>
                      </Tooltip>
                    </Box>
                  </Box>
                );
              })}

              {sprints.length === 0 && datedTickets.length === 0 && (
                <Typography align="center" variant="caption" color="text.secondary" sx={{ display: "block", py: 6 }}>
                  Add due dates to tickets or start a sprint to see your project roadmap timeline.
                </Typography>
              )}
            </Box>
          </Box>
        </Card>
      </Box>
    </Box>
  );
}

function TodayLine({ left }: { left: number }) {
  if (left < 0) return null;
  return (
    <Box
      sx={{
        position: "absolute",
        left,
        top: 0,
        bottom: 0,
        width: 2,
        bgcolor: "#d64545",
        opacity: 0.75,
        zIndex: 1,
        pointerEvents: "none",
      }}
    />
  );
}
