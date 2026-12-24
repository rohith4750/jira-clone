"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AppBar,
  Badge,
  Box,
  Breadcrumbs,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Skeleton,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  BarChart3,
  Bell,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Inbox,
  Kanban,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  Table2,
  Tag,
  Users,
  X,
  Zap,
} from "lucide-react";
import { redirectToLogin } from "@/frontend/api/base-api";
import { useGetMeQuery, useLogoutMutation } from "@/frontend/api/services/auth-api";
import { useGetProjectsQuery } from "@/frontend/api/services/projects-api";
import { useAppActions, useAppDispatch, useAppSelector, useCanCreateTickets, useCurrentUser } from "@/frontend/store/hooks";
import { uiActions } from "@/frontend/store/ui-slice";
import { AppSwitcher } from "@/frontend/components/layout/AppSwitcher";
import { BackButton } from "@/frontend/components/layout/BackButton";
import { LoadErrorBanner } from "@/frontend/components/ui/LoadError";
import { AppLogo } from "@/frontend/components/ui/Logo";
import { Avatar } from "@/frontend/components/ui/Badges";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import { appOf } from "@/frontend/lib/apps";
import { announceSession } from "@/frontend/lib/session-channel";
import { cn } from "@/shared/utils";

const CommandPalette = dynamic(
  () => import("@/frontend/components/layout/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);
const CreateTicketModal = dynamic(
  () => import("@/frontend/components/tickets/CreateTicketModal").then((m) => m.CreateTicketModal),
  { ssr: false }
);
const TicketDrawer = dynamic(
  () => import("@/frontend/components/tickets/TicketDrawer").then((m) => m.TicketDrawer),
  { ssr: false }
);

const DRAWER_EXPANDED = 212;
const DRAWER_COLLAPSED = 56;
// Compact rows on desktop; taller on the mobile drawer, where they are tapped
const NAV_ROW_HEIGHT = { xs: 40, lg: 32 };

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const { user, unreadCount, noSession } = useCurrentUser();
  const canCreate = useCanCreateTickets();
  // Keeps the unread badge current on every page
  useGetMeQuery(undefined, { ...useLivePolling(), selectFromResult: () => ({}) });
  const { openCreateTicket, setCommandOpen } = useAppActions();
  const theme = useAppSelector((s) => s.ui.theme);
  // Jira-style collapsible sidebar rail (persisted in localStorage)
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const commandOpen = useAppSelector((s) => s.ui.commandOpen);
  const createModalOpen = useAppSelector((s) => s.ui.createTicket !== null);
  const drawerOpen = useAppSelector((s) => s.ui.activeTicketKey !== null);
  const [logout] = useLogoutMutation();

  const { data: projects = [], refetch: refetchProjects } = useGetProjectsQuery({ compact: true });
  const [mobileOpen, setMobileOpen] = useState(false);

  // Collapsible nav sections inside the sidebar
  const [openGroups, setOpenGroups] = useState({
    workspace: true,
    activeProject: true,
    projects: true,
  });

  const toggleCollapsed = () => dispatch(uiActions.sidebarToggled());

  // Jira shortcut: press `[` to toggle sidebar open/closed
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const isTyping =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target as HTMLElement)?.isContentEditable;
      if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === "[") {
        e.preventDefault();
        dispatch(uiActions.sidebarToggled());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  const app = appOf(pathname);
  const projectMatch = pathname.match(/^\/(?:projects|repos)\/([^/]+)/);
  const activeProjectKey = projectMatch ? projectMatch[1].toUpperCase() : null;
  const activeProject = projects.find((p) => p.key === activeProjectKey) || null;

  // Someone else may have created the project we just navigated to
  const isUnknownProject = Boolean(activeProjectKey && projects.length > 0 && !activeProject);
  useEffect(() => {
    if (isUnknownProject) refetchProjects();
  }, [isUnknownProject, activeProjectKey, refetchProjects]);

  // Without a user the workspace is never shown, only the login page
  useEffect(() => {
    if (noSession) redirectToLogin();
  }, [noSession]);

  async function handleLogout() {
    const { error } = await logout();
    if (error) return; // Still signed in; the failure shows as a toast
    announceSession("signed-out");
    // A full page load also empties the store
    window.location.replace("/login");
  }

  const inbox = { href: "/notifications", label: "Inbox", icon: Bell, badge: unreadCount, active: pathname.startsWith("/notifications") };
  const ticketNav = [
    { href: "/", label: "Overview", icon: LayoutDashboard, active: pathname === "/" || pathname === "/dashboard" },
    { href: "/projects", label: "Projects", icon: FolderKanban, active: pathname === "/projects" },
    { href: "/search", label: "Search", icon: Search, active: pathname.startsWith("/search") },
    { href: "/reports", label: "Reports", icon: BarChart3, active: pathname.startsWith("/reports") },
    inbox,
    { href: "/users", label: "Users & Roles", icon: Users, active: pathname.startsWith("/users") },
  ];

  const mainNav = {
    PyTicket: ticketNav,
    PyDocs: [{ href: "/docs", label: "All docs", icon: FileText, active: pathname === "/docs" }, inbox],
    PyRepo: [{ href: "/repos", label: "Repositories", icon: FileCode2, active: pathname === "/repos" }, inbox],
  }[app];

  const repoNav = activeProject
    ? [
        { href: `/repos/${activeProject.key}`, label: "Files", icon: FileCode2, exact: true },
        { href: `/repos/${activeProject.key}/commits`, label: "Commits", icon: GitCommitHorizontal },
        { href: `/repos/${activeProject.key}/branches`, label: "Branches", icon: GitBranch },
        { href: `/repos/${activeProject.key}/pulls`, label: "Pull requests", icon: GitPullRequest },
      ]
    : [];

  const projectNav: Array<{ href: string; label: string; icon: typeof FileText; exact?: boolean }> = app === "PyRepo" ? repoNav : activeProject
    ? [
        { href: `/projects/${activeProject.key}/board`, label: "Board", icon: Kanban },
        { href: `/projects/${activeProject.key}/backlog`, label: "Backlog & Sprints", icon: ListTodo },
        { href: `/projects/${activeProject.key}/list`, label: "List", icon: Table2 },
        { href: `/projects/${activeProject.key}/timeline`, label: "Timeline", icon: CalendarRange },
        { href: `/projects/${activeProject.key}/calendar`, label: "Calendar", icon: CalendarDays },
        { href: `/projects/${activeProject.key}/pages`, label: "Docs", icon: FileText },
        { href: `/projects/${activeProject.key}/epics`, label: "Epics & Tree", icon: Zap },
        { href: `/projects/${activeProject.key}/releases`, label: "Releases", icon: Tag },
        { href: `/projects/${activeProject.key}/forms`, label: "Intake Forms", icon: Inbox },
        { href: `/projects/${activeProject.key}/settings`, label: "Workflow & Settings", icon: Settings },
      ]
    : [];

  const renderNavItem = (
    item: { href: string; label: string; icon: React.ComponentType<{ size?: number }>; active?: boolean; badge?: number },
    isRail: boolean
  ) => {
    const Icon = item.icon;
    const button = (
      <ListItemButton
        key={item.href}
        component={Link}
        href={item.href}
        onClick={() => setMobileOpen(false)}
        sx={{
          position: "relative",
          borderRadius: "8px",
          px: isRail ? 0 : 1.25,
          py: 0,
          height: NAV_ROW_HEIGHT,
          justifyContent: isRail ? "center" : "flex-start",
          color: item.active ? "#ffffff" : "rgba(255,255,255,0.82)",
          bgcolor: item.active ? "rgba(255,255,255,0.11)" : "transparent",
          "&:hover": {
            bgcolor: item.active ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.06)",
            color: "#ffffff",
          },
        }}
      >
        {item.active && (
          <Box
            sx={{
              position: "absolute",
              left: 0,
              top: 6,
              bottom: 6,
              width: 3.5,
              borderRadius: 99,
              bgcolor: "#0e9cb0",
            }}
          />
        )}
        <ListItemIcon
          sx={{
            minWidth: isRail ? "auto" : 28,
            color: "inherit",
            opacity: item.active ? 1 : 0.78,
            justifyContent: "center",
          }}
        >
          <Badge
            color="error"
            badgeContent={isRail && item.badge ? item.badge : 0}
            max={99}
            sx={{ "& .MuiBadge-badge": { fontSize: "0.58rem", height: 15, minWidth: 15 } }}
          >
            <Icon size={17} />
          </Badge>
        </ListItemIcon>
        {!isRail && (
          <>
            <ListItemText
              primary={item.label}
              sx={{ my: 0 }}
              slotProps={{
                primary: {
                  sx: { fontSize: "0.8rem", fontWeight: item.active ? 600 : 400 },
                  noWrap: true,
                },
              }}
            />
            {item.badge && item.badge > 0 ? (
              <Chip
                size="small"
                label={item.badge > 99 ? "99+" : item.badge}
                sx={{
                  height: 18,
                  fontSize: "0.62rem",
                  fontWeight: 700,
                  bgcolor: "#d64545",
                  color: "#fff",
                  "& .MuiChip-label": { px: 0.75 },
                }}
              />
            ) : null}
          </>
        )}
      </ListItemButton>
    );

    return isRail ? (
      <Tooltip key={item.href} title={item.label} placement="right" arrow>
        {button}
      </Tooltip>
    ) : (
      button
    );
  };

  const buildSidebar = (isRail: boolean, isMobile = false) => (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        bgcolor: "var(--surface-sidebar)",
        color: "#ffffff",
        overflow: "hidden",
      }}
    >
      {/* 56px Brand Header aligned seamlessly with Topbar */}
      <Box
        sx={{
          height: 56,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: isRail ? "center" : "space-between",
          px: isRail ? 1 : 1.5,
          borderBottom: "1px solid rgba(255,255,255,0.1)",
        }}
      >
        <Link href={mainNav[0].href} onClick={() => setMobileOpen(false)} style={{ display: "flex", alignItems: "center", minWidth: 0 }}>
          {isRail ? <AppLogo app={app} dark iconOnly /> : <AppLogo app={app} dark compact />}
        </Link>
        {isMobile && (
          <IconButton
            size="small"
            onClick={() => setMobileOpen(false)}
            sx={{ color: "rgba(255,255,255,0.7)" }}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </IconButton>
        )}
      </Box>

      <AppSwitcher current={app} project={activeProject} isRail={isRail} onNavigate={() => setMobileOpen(false)} />

      {/* Scrollable Navigation */}
      <Box sx={{ flex: 1, overflowY: "auto", overflowX: "hidden", px: isRail ? 0.75 : 1, py: 1.25 }}>
        {/* Search Trigger */}
        {isRail ? (
          <Tooltip title="Search tickets (⌘K)" placement="right" arrow>
            <IconButton
              onClick={() => setCommandOpen(true)}
              sx={{
                width: "100%",
                height: 32,
                mb: 1,
                borderRadius: "8px",
                bgcolor: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.14)",
                color: "rgba(255,255,255,0.8)",
                "&:hover": { bgcolor: "rgba(255,255,255,0.12)", color: "#fff" },
              }}
            >
              <Search size={16} />
            </IconButton>
          </Tooltip>
        ) : (
          <Button
            fullWidth
            onClick={() => setCommandOpen(true)}
            sx={{
              mb: 1.25,
              justifyContent: "flex-start",
              gap: 1,
              px: 1.25,
              py: 0.5,
              borderRadius: "8px",
              bgcolor: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.14)",
              color: "rgba(255,255,255,0.7)",
              fontSize: "0.75rem",
              fontWeight: 500,
              "&:hover": { bgcolor: "rgba(255,255,255,0.11)", color: "#fff" },
            }}
          >
            <Search size={14} />
            <Box component="span" sx={{ flex: 1, textAlign: "left" }}>Search tickets…</Box>
            <Box
              component="span"
              sx={{
                fontFamily: "var(--font-mono)",
                fontSize: "0.62rem",
                px: 0.75,
                py: 0.15,
                borderRadius: "4px",
                bgcolor: "rgba(255,255,255,0.1)",
                border: "1px solid rgba(255,255,255,0.15)",
              }}
            >
              ⌘K
            </Box>
          </Button>
        )}

        {/* Collapsible Workspace Group */}
        {!isRail && (
          <button
            type="button"
            onClick={() => setOpenGroups((g) => ({ ...g, workspace: !g.workspace }))}
            className="flex w-full items-center justify-between px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/50 hover:text-white/80 transition"
          >
            <span>Workspace</span>
            <ChevronDown
              size={13}
              className={cn("transition-transform", !openGroups.workspace && "-rotate-90")}
            />
          </button>
        )}
        <Collapse in={isRail || openGroups.workspace}>
          <List disablePadding sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
            {mainNav.map((item) => renderNavItem(item, isRail))}
          </List>
        </Collapse>

        {/* Active Project Collapsible Group */}
        {activeProject && (
          <>
            <Divider sx={{ my: 1, borderColor: "rgba(255,255,255,0.1)" }} />
            {!isRail && (
              <button
                type="button"
                onClick={() => setOpenGroups((g) => ({ ...g, activeProject: !g.activeProject }))}
                className="flex w-full items-center justify-between gap-2 px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#54cedc] hover:text-white transition"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-2 w-2 rounded-sm shrink-0" style={{ backgroundColor: activeProject.color }} />
                  <span className="truncate">{activeProject.name}</span>
                </span>
                <ChevronDown
                  size={13}
                  className={cn("shrink-0 transition-transform", !openGroups.activeProject && "-rotate-90")}
                />
              </button>
            )}
            <Collapse in={isRail || openGroups.activeProject}>
              <List disablePadding sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
                {projectNav.map((item) =>
                  renderNavItem(
                    {
                      ...item,
                      active: pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`)),
                    },
                    isRail
                  )
                )}
              </List>
            </Collapse>
          </>
        )}

        {/* Projects Switcher Group */}
        <Divider sx={{ my: 1, borderColor: "rgba(255,255,255,0.1)" }} />
        {!isRail && (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 1.25, pb: 0.5 }}>
            <button
              type="button"
              onClick={() => setOpenGroups((g) => ({ ...g, projects: !g.projects }))}
              className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/50 hover:text-white/80 transition"
            >
              <span>Projects</span>
              <ChevronDown
                size={13}
                className={cn("transition-transform", !openGroups.projects && "-rotate-90")}
              />
            </button>
            <Link href="/projects" style={{ fontSize: "0.68rem", color: "#54cedc", fontWeight: 600 }}>
              All
            </Link>
          </Box>
        )}
        <Collapse in={isRail || openGroups.projects}>
          <List disablePadding sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
            {projects.map((p) => {
              const isCurrent = activeProjectKey === p.key;
              const row = (
                <ListItemButton
                  key={p.id}
                  component={Link}
                  href={app === "PyRepo" ? `/repos/${p.key}` : `/projects/${p.key}/${app === "PyDocs" ? "pages" : "board"}`}
                  onClick={() => setMobileOpen(false)}
                  sx={{
                    borderRadius: "8px",
                    px: isRail ? 0 : 1.25,
                    py: 0,
                    height: NAV_ROW_HEIGHT,
                    gap: isRail ? 0 : 1,
                    justifyContent: isRail ? "center" : "flex-start",
                    color: isCurrent ? "#fff" : "rgba(255,255,255,0.78)",
                    bgcolor: isCurrent ? "rgba(255,255,255,0.10)" : "transparent",
                    "&:hover": { bgcolor: "rgba(255,255,255,0.06)", color: "#fff" },
                  }}
                >
                  <Box
                    sx={{
                      width: 22,
                      height: 22,
                      borderRadius: "6px",
                      bgcolor: p.color,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "0.6rem",
                      fontWeight: 700,
                      color: "#fff",
                      flexShrink: 0,
                      border: "1px solid rgba(255,255,255,0.22)",
                    }}
                  >
                    {p.key.slice(0, 2)}
                  </Box>
                  {!isRail && (
                    <>
                      <ListItemText
                        primary={p.name}
                        sx={{ my: 0 }}
                        slotProps={{
                          primary: {
                            sx: { fontSize: "0.78rem", fontWeight: isCurrent ? 600 : 400 },
                            noWrap: true,
                          },
                        }}
                      />
                      <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.62rem", color: "rgba(255,255,255,0.45)" }}>
                        {p.key}
                      </Typography>
                    </>
                  )}
                </ListItemButton>
              );

              return isRail ? (
                <Tooltip key={p.id} title={`${p.name} (${p.key})`} placement="right" arrow>
                  {row}
                </Tooltip>
              ) : (
                row
              );
            })}
          </List>
        </Collapse>
      </Box>

      {/* Bottom User Card */}
      <Box sx={{ p: isRail ? 0.75 : 1, borderTop: "1px solid rgba(255,255,255,0.1)" }}>
        {user ? (
          isRail ? (
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
              <Avatar name={user.name} color={user.avatarColor} size="md" />
              <Tooltip title="Sign out" placement="right" arrow>
                <IconButton
                  size="small"
                  onClick={handleLogout}
                  sx={{
                    color: "rgba(255,255,255,0.65)",
                    "&:hover": { bgcolor: "rgba(214,69,69,0.25)", color: "#f7cccc" },
                  }}
                >
                  <LogOut size={15} />
                </IconButton>
              </Tooltip>
            </Box>
          ) : (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                p: 0.75,
                borderRadius: "8px",
                bgcolor: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.14)",
              }}
            >
              <Avatar name={user.name} color={user.avatarColor} size="md" />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography noWrap sx={{ fontSize: "0.75rem", fontWeight: 600, color: "#fff" }}>
                  {user.name}
                </Typography>
                <Chip
                  size="small"
                  label={user.role}
                  sx={{
                    mt: 0.25,
                    height: 16,
                    fontSize: "0.58rem",
                    fontWeight: 700,
                    bgcolor: "rgba(14,156,176,0.26)",
                    color: "#54cedc",
                    "& .MuiChip-label": { px: 0.75 },
                  }}
                />
              </Box>
              <Tooltip title="Sign out" arrow>
                <IconButton
                  size="small"
                  onClick={handleLogout}
                  sx={{
                    color: "rgba(255,255,255,0.65)",
                    "&:hover": { bgcolor: "rgba(214,69,69,0.25)", color: "#f7cccc" },
                  }}
                >
                  <LogOut size={15} />
                </IconButton>
              </Tooltip>
            </Box>
          )
        ) : (
          <Skeleton variant="rounded" height={44} sx={{ bgcolor: "rgba(255,255,255,0.08)" }} />
        )}
      </Box>
    </Box>
  );

  if (noSession) {
    return (
      <Box sx={{ display: "flex", height: "100vh", alignItems: "center", justifyContent: "center" }}>
        <CircularProgress aria-label="Opening the login page" />
      </Box>
    );
  }

  const sidebarWidth = collapsed ? DRAWER_COLLAPSED : DRAWER_EXPANDED;

  return (
    <Box sx={{ display: "flex", height: "100vh", width: "100%", overflow: "hidden", bgcolor: "background.default" }}>
      {/* Desktop Permanent Collapsible MUI Drawer with Jira-style edge toggle handle */}
      <Box
        sx={{
          display: { xs: "none", lg: "block" },
          position: "relative",
          width: sidebarWidth,
          flexShrink: 0,
          transition: "width 220ms cubic-bezier(0.2, 0, 0, 1)",
        }}
      >
        <Drawer
          variant="permanent"
          sx={{
            width: sidebarWidth,
            "& .MuiDrawer-paper": {
              width: sidebarWidth,
              boxSizing: "border-box",
              borderRight: "1px solid rgba(255,255,255,0.08)",
              transition: "width 220ms cubic-bezier(0.2, 0, 0, 1)",
              overflowX: "hidden",
            },
          }}
        >
          {buildSidebar(collapsed)}
        </Drawer>

        {/* Jira-style floating edge collapse/expand handle */}
        <Tooltip title={collapsed ? "Expand sidebar ([)" : "Collapse sidebar ([)"} placement="right" arrow>
          <IconButton
            size="small"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            sx={{
              position: "absolute",
              top: 44,
              right: -12,
              zIndex: 1201,
              width: 24,
              height: 24,
              bgcolor: "background.paper",
              border: 1,
              borderColor: "divider",
              boxShadow: "0 2px 6px rgba(10,37,64,0.16)",
              color: "text.secondary",
              "&:hover": {
                bgcolor: "#1a6fbe",
                borderColor: "#1a6fbe",
                color: "#fff",
              },
            }}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </IconButton>
        </Tooltip>
      </Box>

      {/* Mobile Temporary Drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", lg: "none" },
          "& .MuiDrawer-paper": {
            width: 248,
            boxSizing: "border-box",
          },
        }}
      >
        {buildSidebar(false, true)}
      </Drawer>

      {/* Full-Bleed Main Outlet Column */}
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <AppBar
          position="static"
          color="inherit"
          elevation={0}
          sx={{
            borderBottom: 1,
            borderColor: "divider",
            bgcolor: "background.paper",
          }}
        >
          <Toolbar sx={{ minHeight: "56px !important", height: 56, px: { xs: 2, lg: 2.5 }, justifyContent: "space-between", gap: 2 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
              <IconButton
                size="small"
                onClick={() => setMobileOpen(true)}
                sx={{ display: { lg: "none" }, color: "text.secondary" }}
                aria-label="Open menu"
              >
                <Menu size={18} />
              </IconButton>

              <Tooltip title={collapsed ? "Expand sidebar ([)" : "Collapse sidebar ([)"} arrow>
                <IconButton
                  size="small"
                  onClick={toggleCollapsed}
                  sx={{ display: { xs: "none", lg: "inline-flex" }, color: "text.secondary" }}
                  aria-label="Toggle sidebar"
                >
                  {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
                </IconButton>
              </Tooltip>

              <BackButton />

              {activeProject ? (
                <Breadcrumbs
                  aria-label="breadcrumb"
                  // Long names are cut short. A phone has no room, and project pages show the name below this bar.
                  sx={{
                    display: { xs: "none", sm: "block" },
                    minWidth: 0,
                    fontSize: "0.82rem",
                    "& ol": { flexWrap: "nowrap" },
                    "& li:last-of-type": { minWidth: 0 },
                  }}
                >
                  <Link href={app === "PyTicket" ? "/projects" : mainNav[0].href} className="text-ink-muted hover:text-ink hidden sm:inline">
                    {app === "PyTicket" ? "Projects" : app}
                  </Link>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                    <Box sx={{ width: 9, height: 9, flexShrink: 0, borderRadius: "2px", bgcolor: activeProject.color }} />
                    <Typography noWrap sx={{ fontWeight: 700, fontSize: "0.82rem", color: "text.primary" }}>
                      {activeProject.name}
                    </Typography>
                    {activeProject.githubRepo && (
                      <Chip
                        size="small"
                        variant="outlined"
                        icon={<GitBranch size={11} style={{ marginLeft: 6 }} />}
                        label={activeProject.githubRepo}
                        sx={{
                          display: { xs: "none", xl: "inline-flex" },
                          height: 22,
                          fontFamily: "var(--font-mono)",
                          fontSize: "0.66rem",
                        }}
                      />
                    )}
                  </Box>
                </Breadcrumbs>
              ) : (
                <Box sx={{ display: { xs: "none", sm: "flex" }, alignItems: "center", gap: 1.25 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: "0.84rem", color: "text.primary" }}>
                    PySuite
                  </Typography>
                </Box>
              )}
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              {canCreate && (
                <Tooltip title="Create ticket (Shortcut: C)" arrow>
                  <Button
                    variant="contained"
                    color="primary"
                    size="small"
                    startIcon={<Plus size={15} />}
                    onClick={() => openCreateTicket(activeProject ? { projectId: activeProject.id } : {})}
                    sx={{ height: 36, px: 1.75, fontSize: "0.8rem" }}
                  >
                    Create
                  </Button>
                </Tooltip>
              )}

              {/* Pycube DS Sliding Theme Toggle Pill */}
              <Tooltip title={`Switch to ${theme === "light" ? "dark" : "light"} mode`} arrow>
                <button
                  type="button"
                  onClick={() => dispatch(uiActions.themeToggled())}
                  aria-label="Toggle theme"
                  className="relative inline-flex h-[34px] w-[62px] items-center justify-between rounded-full bg-[var(--toggle-bg)] p-1 transition-colors"
                >
                  <span
                    className={cn(
                      "absolute left-1 top-1 h-[26px] w-[26px] rounded-full bg-[var(--toggle-thumb)] shadow-sm transition-transform duration-300",
                      theme === "dark" && "translate-x-[28px]"
                    )}
                  />
                  <span className="relative z-10 flex h-[26px] w-[26px] items-center justify-center text-[var(--icon-sun)]">
                    <Sun size={14} />
                  </span>
                  <span className="relative z-10 flex h-[26px] w-[26px] items-center justify-center text-[var(--icon-moon)]">
                    <Moon size={14} />
                  </span>
                </button>
              </Tooltip>

              <Tooltip title="Notifications" arrow>
                <IconButton
                  component={Link}
                  href="/notifications"
                  size="small"
                  sx={{ width: 34, height: 34, color: "text.secondary" }}
                >
                  <Badge color="error" variant="dot" invisible={unreadCount === 0} overlap="circular">
                    <Bell size={19} />
                  </Badge>
                </IconButton>
              </Tooltip>
            </Box>
          </Toolbar>
        </AppBar>

        <LoadErrorBanner />

        {/* Scrollable Full-Bleed Page Outlet */}
        <Box component="main" sx={{ flex: 1, overflowY: "auto", minWidth: 0 }}>
          {children}
        </Box>
      </Box>

      {/* Global Overlays (lazy-loaded & mounted only when opened) */}
      {commandOpen && <CommandPalette />}
      {createModalOpen && <CreateTicketModal projects={projects} />}
      {drawerOpen && <TicketDrawer />}
    </Box>
  );
}
