"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, Chip, Tab, Tabs, Typography } from "@mui/material";
import { CalendarDays, CalendarRange, /* FileCode2, */ FileText, Inbox, Kanban, ListTodo, Settings, Table2, Tag, Zap } from "lucide-react";

export function ProjectHeader({
  projectKey,
  projectName,
  projectColor = "#1a6fbe",
  description,
  actions,
}: {
  projectKey: string;
  projectName: string;
  projectColor?: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const base = `/projects/${projectKey}`;

  const tabs = [
    { href: `${base}/board`, label: "Board", icon: <Kanban size={15} /> },
    { href: `${base}/backlog`, label: "Backlog & Sprints", icon: <ListTodo size={15} /> },
    { href: `${base}/list`, label: "List", icon: <Table2 size={15} /> },
    { href: `${base}/timeline`, label: "Timeline", icon: <CalendarRange size={15} /> },
    { href: `${base}/calendar`, label: "Calendar", icon: <CalendarDays size={15} /> },
    { href: `${base}/pages`, label: "Docs", icon: <FileText size={15} /> },
    // PyRepo is switched off
    // { href: `/repos/${projectKey}`, label: "Code", icon: <FileCode2 size={15} /> },
    { href: `${base}/epics`, label: "Epics", icon: <Zap size={15} /> },
    { href: `${base}/releases`, label: "Releases", icon: <Tag size={15} /> },
    { href: `${base}/forms`, label: "Forms", icon: <Inbox size={15} /> },
    { href: `${base}/settings`, label: "Workflow & Settings", icon: <Settings size={15} /> },
  ];

  const activeIdx = Math.max(
    0,
    tabs.findIndex((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
  );

  return (
    <Box
      sx={{
        borderBottom: 1,
        borderColor: "divider",
        bgcolor: "background.paper",
        px: { xs: 2, lg: 2.5 },
        pt: 1.5,
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.5,
          pb: 0.5,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0 }}>
          <Box
            sx={{
              width: 38,
              height: 38,
              borderRadius: "10px",
              bgcolor: projectColor,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.78rem",
              fontWeight: 800,
              color: "#fff",
              flexShrink: 0,
              boxShadow: "0 2px 6px rgba(10,37,64,0.16)",
            }}
          >
            {projectKey.slice(0, 2)}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700 }}>
                {projectName}
              </Typography>
              <Chip
                size="small"
                label={projectKey}
                sx={{
                  height: 20,
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.66rem",
                  fontWeight: 700,
                }}
              />
            </Box>
            {description && (
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block", maxWidth: 560 }}>
                {description}
              </Typography>
            )}
          </Box>
        </Box>
        {actions && <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>{actions}</Box>}
      </Box>

      <Tabs
        value={activeIdx}
        variant="scrollable"
        scrollButtons="auto"
        textColor="primary"
        indicatorColor="primary"
        sx={{
          // An arrow that can't be used would only leave a gap
          "& .MuiTabs-scrollButtons.Mui-disabled": { display: "none" },
          "& .MuiTab-root": { minWidth: 0, px: 1 },
          "& .MuiTab-root > .MuiTab-icon": { mr: 0.75 },
        }}
      >
        {tabs.map((tab) => (
          <Tab
            key={tab.href}
            component={Link}
            href={tab.href}
            icon={tab.icon}
            iconPosition="start"
            label={tab.label}
          />
        ))}
      </Tabs>
    </Box>
  );
}
