import { UserRole, TicketPriority, TicketType, StatusCategory, SprintStatus, ReleaseStatus, TicketLinkType } from "@prisma/client";

export const CATEGORY_LABEL: Record<StatusCategory, string> = { TODO: "To do", IN_PROGRESS: "In progress", DONE: "Done" };

export const SPRINT_STATUS_LABEL: Record<SprintStatus, string> = { PLANNED: "Planned", ACTIVE: "Active", COMPLETED: "Completed" };

export const RELEASE_STATUS_LABEL: Record<ReleaseStatus, string> = { UNRELEASED: "Not released", RELEASED: "Released", ARCHIVED: "Archived" };

export const DEFAULT_WORKFLOW_PRESETS = {
  pyticket: {
    name: "PyTicket Standard (5 Columns)",
    description: "To Do → In Progress → In Review → Testing → Done",
    statuses: [
      { name: "To Do", key: "todo", category: "TODO" as StatusCategory, color: "#64748b", order: 0, isDefault: true, wipLimit: null },
      { name: "In Progress", key: "in_progress", category: "IN_PROGRESS" as StatusCategory, color: "#2563eb", order: 1, isDefault: false, wipLimit: 6 },
      { name: "In Review", key: "in_review", category: "IN_PROGRESS" as StatusCategory, color: "#7c3aed", order: 2, isDefault: false, wipLimit: 4 },
      { name: "Testing", key: "testing", category: "IN_PROGRESS" as StatusCategory, color: "#d97706", order: 3, isDefault: false, wipLimit: 4 },
      { name: "Done", key: "done", category: "DONE" as StatusCategory, color: "#059669", order: 4, isDefault: false, wipLimit: null },
    ],
  },
  kanban: {
    name: "Compact Flow (4 Columns)",
    description: "Backlog → Active → Review → Shipped",
    statuses: [
      { name: "Backlog", key: "backlog", category: "TODO" as StatusCategory, color: "#64748b", order: 0, isDefault: true, wipLimit: null },
      { name: "Active", key: "active", category: "IN_PROGRESS" as StatusCategory, color: "#0284c7", order: 1, isDefault: false, wipLimit: 5 },
      { name: "Review", key: "review", category: "IN_PROGRESS" as StatusCategory, color: "#9333ea", order: 2, isDefault: false, wipLimit: 3 },
      { name: "Shipped", key: "shipped", category: "DONE" as StatusCategory, color: "#10b981", order: 3, isDefault: false, wipLimit: null },
    ],
  },
  product: {
    name: "Product & QA Flow (6 Columns)",
    description: "Backlog → Design → Dev → Code Review → QA → Deployed",
    statuses: [
      { name: "Backlog", key: "backlog", category: "TODO" as StatusCategory, color: "#64748b", order: 0, isDefault: true, wipLimit: null },
      { name: "Design", key: "design", category: "IN_PROGRESS" as StatusCategory, color: "#ec4899", order: 1, isDefault: false, wipLimit: 3 },
      { name: "Dev", key: "dev", category: "IN_PROGRESS" as StatusCategory, color: "#2563eb", order: 2, isDefault: false, wipLimit: 5 },
      { name: "Code Review", key: "code_review", category: "IN_PROGRESS" as StatusCategory, color: "#7c3aed", order: 3, isDefault: false, wipLimit: 4 },
      { name: "QA", key: "qa", category: "IN_PROGRESS" as StatusCategory, color: "#f59e0b", order: 4, isDefault: false, wipLimit: 4 },
      { name: "Deployed", key: "deployed", category: "DONE" as StatusCategory, color: "#059669", order: 5, isDefault: false, wipLimit: null },
    ],
  },
};

export const PRIORITY_META: Record<
  TicketPriority,
  { label: string; color: string; bg: string; darkBg: string; rank: number }
> = {
  CRITICAL: {
    label: "Critical",
    color: "#dc2626",
    bg: "bg-red-50 text-red-700 border-red-200",
    darkBg: "dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/60",
    rank: 0,
  },
  HIGH: {
    label: "High",
    color: "#ea580c",
    bg: "bg-orange-50 text-orange-700 border-orange-200",
    darkBg: "dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/60",
    rank: 1,
  },
  MEDIUM: {
    label: "Medium",
    color: "#d97706",
    bg: "bg-amber-50 text-amber-700 border-amber-200",
    darkBg: "dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
    rank: 2,
  },
  LOW: {
    label: "Low",
    color: "#64748b",
    bg: "bg-slate-50 text-slate-600 border-slate-200",
    darkBg: "dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700",
    rank: 3,
  },
};

export const TYPE_META: Record<
  TicketType,
  { label: string; color: string; bg: string }
> = {
  EPIC: { label: "Epic", color: "#7c3aed", bg: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/60" },
  STORY: { label: "Story", color: "#059669", bg: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60" },
  TASK: { label: "Task", color: "#2563eb", bg: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60" },
  BUG: { label: "Bug", color: "#dc2626", bg: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60" },
  SUBTASK: { label: "Subtask", color: "#0891b2", bg: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800/60" },
};

export const ROLE_META: Record<
  UserRole,
  { label: string; description: string; badge: string }
> = {
  ADMIN: {
    label: "Admin",
    description: "Full workspace control, user & role management, project deletion, integrations",
    badge: "bg-[#eaf3fb] text-[#0e5aa0] border-[#a5cbec] dark:bg-[#0a3a66] dark:text-[#cfe3f6] dark:border-[#1a6fbe]",
  },
  MANAGER: {
    label: "Manager",
    description: "Create projects, manage sprints, releases, workflows, automations, and reports",
    badge: "bg-[#e5f8fa] text-[#0a6373] border-[#8fe2ea] dark:bg-[#0a6373]/60 dark:text-[#c2eff3] dark:border-[#0e9cb0]",
  },
  MEMBER: {
    label: "Member",
    description: "Create & edit tickets, drag across board, comment, upload attachments, link issues",
    badge: "bg-[#e6f6ee] text-[#0f6243] border-[#c2ead5] dark:bg-[#0f6243]/60 dark:text-[#c2ead5] dark:border-[#1f9d6b]",
  },
  VIEWER: {
    label: "Viewer",
    description: "Read-only access to projects, boards, backlog, reports, and ticket history",
    badge: "bg-[#eef2f7] text-[#4a5969] border-[#cbd4e0] dark:bg-[#143456] dark:text-[#e1e7ef] dark:border-[#344050]",
  },
};

export const LINK_TYPE_META: Record<
  TicketLinkType,
  { outward: string; inward: string; badge: string }
> = {
  BLOCKS: {
    outward: "blocks",
    inward: "is blocked by",
    badge: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
  },
  DUPLICATES: {
    outward: "duplicates",
    inward: "is duplicated by",
    badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  RELATES_TO: {
    outward: "relates to",
    inward: "relates to",
    badge: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
};

export const ROLE_RANK: Record<UserRole, number> = {
  VIEWER: 0,
  MEMBER: 1,
  MANAGER: 2,
  ADMIN: 3,
};

export const STORY_POINT_OPTIONS = [1, 2, 3, 5, 8, 13, 21];

export const PROJECT_COLORS = [
  "#4f46e5",
  "#2563eb",
  "#0891b2",
  "#059669",
  "#d97706",
  "#e11d48",
  "#7c3aed",
  "#0f172a",
];

export const PERMISSION_MATRIX = [
  { capability: "Open every project without being given access", ADMIN: true, MANAGER: false, MEMBER: false, VIEWER: false },
  { capability: "View boards, backlog & reports of their projects", ADMIN: true, MANAGER: true, MEMBER: true, VIEWER: true },
  { capability: "Create & edit tickets, subtasks, links", ADMIN: true, MANAGER: true, MEMBER: true, VIEWER: false },
  { capability: "Move tickets on board & comment with @mentions", ADMIN: true, MANAGER: true, MEMBER: true, VIEWER: false },
  { capability: "Upload & delete ticket attachments", ADMIN: true, MANAGER: true, MEMBER: true, VIEWER: false },
  { capability: "Create, start & complete sprints", ADMIN: true, MANAGER: true, MEMBER: false, VIEWER: false },
  { capability: "Create & ship releases / versions", ADMIN: true, MANAGER: true, MEMBER: false, VIEWER: false },
  { capability: "Create projects & edit custom workflows", ADMIN: true, MANAGER: true, MEMBER: false, VIEWER: false },
  { capability: "Configure automation rules, forms & GitHub", ADMIN: true, MANAGER: true, MEMBER: false, VIEWER: false },
  { capability: "Give people access to their projects", ADMIN: true, MANAGER: true, MEMBER: false, VIEWER: false },
  { capability: "Manage users, roles & account status", ADMIN: true, MANAGER: false, MEMBER: false, VIEWER: false },
  { capability: "Delete projects permanently", ADMIN: true, MANAGER: false, MEMBER: false, VIEWER: false },
];
