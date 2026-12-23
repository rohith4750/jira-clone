import type { CustomFieldType, TicketPriority, TicketType, UserRole } from "@prisma/client";
import type {
  LabelDTO,
  ProjectSummaryDTO,
  ReleaseDTO,
  SafeUser,
  SprintDTO,
  TicketCardDTO,
  WorkflowStatusDTO,
} from "@/shared/types";

// Response shapes of the /api routes that more than one screen reads.

export interface IntakeFormItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  defaultType: string;
  defaultPriority: string;
  enabled: boolean;
  submissionsCount: number;
}

export interface CustomFieldDTO {
  id: string;
  name: string;
  type: CustomFieldType;
  /** Choices of a SELECT field */
  options: string[];
}

export interface WorkflowRuleItem {
  id: string;
  fromStatus: WorkflowStatusDTO | null;
  toStatus: WorkflowStatusDTO;
  requiredRole: string | null;
  requireAssignee: boolean;
  requireComment: boolean;
  description: string;
}

export interface AutomationRuleItem {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  triggerEvent: string;
  conditionField: string | null;
  conditionValue: string | null;
  actionType: string;
  actionValue: string;
  executionCount: number;
  lastRunAt: string | null;
}

/** GET /api/projects/[key] */
export interface ProjectDetailDTO {
  id: string;
  key: string;
  name: string;
  description: string;
  color: string;
  githubRepo: string | null;
  /** The signed-in user's role in this project */
  myRole: UserRole;
  /** `roleOverride` is null when the workspace role applies */
  members: Array<{ userId: string; roleOverride: UserRole | null }>;
  customFields: CustomFieldDTO[];
  githubWebhookSecretSet: boolean;
  slackWebhookUrl: string | null;
  slackChannel: string | null;
  slackEnabled: boolean;
  slackEvents: string[];
  statuses: WorkflowStatusDTO[];
  labels: LabelDTO[];
  sprints: SprintDTO[];
  releases: ReleaseDTO[];
  workflowRules: WorkflowRuleItem[];
  automationRules: AutomationRuleItem[];
  intakeForms: IntakeFormItem[];
  slackLogs: Array<{
    id: string;
    channel: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
}

/** GET /api/projects/[key]/epics */
export interface EpicNode {
  id: string;
  key: string;
  title: string;
  description: string;
  status: WorkflowStatusDTO;
  assignee: SafeUser | null;
  release: { id: string; name: string } | null;
  stats: {
    totalStories: number;
    doneStories: number;
    totalPoints: number;
    donePoints: number;
    progressPct: number;
  };
  epicKids: Array<{
    id: string;
    key: string;
    title: string;
    type: TicketType;
    storyPoints: number | null;
    status: WorkflowStatusDTO;
    assignee: SafeUser | null;
    sprint: { id: string; name: string } | null;
    subtasks: Array<{
      id: string;
      key: string;
      title: string;
      status: WorkflowStatusDTO;
      assignee: SafeUser | null;
    }>;
  }>;
}

/** GET /api/projects/[key]/releases */
export interface ReleaseWithTickets extends ReleaseDTO {
  tickets: Array<{
    id: string;
    key: string;
    title: string;
    type: TicketType;
    storyPoints: number | null;
    status: WorkflowStatusDTO;
    assignee: SafeUser | null;
  }>;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
  actor: SafeUser | null;
  ticket: { id: string; key: string; title: string } | null;
}

export interface EmailItem {
  id: string;
  toEmail: string;
  subject: string;
  body: string;
  status: string;
  ticketKey: string | null;
  createdAt: string;
}

export interface WorkLogItem {
  id: string;
  minutes: number;
  description: string;
  loggedAt: string;
  userId: string;
  userName: string;
  userColor: string;
}

export interface ReactionItem {
  commentId: string;
  emoji: string;
  userId: string;
}

/** GET /api/dashboard */
export interface MetricBar {
  id: string;
  label: string;
  value: number;
}

interface PeriodMetrics {
  completed: number;
  /** Median days from created to done. Null when nothing was completed. */
  medianDays: number | null;
  minutesLogged: number;
}

/** The last 30 days, and the 30 before to compare with */
export interface RecentMetrics {
  current: PeriodMetrics;
  previous: PeriodMetrics;
}

export interface DashboardData {
  stats: {
    totalProjects: number;
    openTickets: number;
    myOpenTickets: number;
    blockedTickets: number;
    doneTickets: number;
    unreadNotifications: number;
    todoTickets: number;
    inProgressTickets: number;
    unassignedTickets: number;
  };
  openByPriority: Record<TicketPriority, number>;
  /** Times tickets were created and completed in the last two weeks. The browser groups them by local day. */
  flow: { created: string[]; completed: string[] };
  /** Open tickets that are overdue or due within about a week, earliest first */
  dueTickets: Array<Pick<TicketCardDTO, "id" | "key" | "title" | "type" | "priority"> & { dueDate: string }>;
  recent: RecentMetrics;
  openAges: MetricBar[];
  /** Open tickets of the busiest people. The id is the user's. */
  openByPerson: MetricBar[];
  myTickets: TicketCardDTO[];
  blockedTickets: TicketCardDTO[];
  projects: Array<
    Pick<ProjectSummaryDTO, "id" | "key" | "name" | "description" | "color" | "lead"> & {
      activeSprintName: string | null;
      totalTickets: number;
      doneTickets: number;
      blockedTickets: number;
      progressPct: number;
    }
  >;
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

/** The filters of the Search page. An empty string or false means the filter is off. */
export interface SearchFilters {
  q: string;
  projectKey: string;
  type: string;
  priority: string;
  assigneeId: string;
  blocked: boolean;
  mine: boolean;
  open: boolean;
  unassigned: boolean;
}

/** GET /api/saved-searches */
export interface SavedSearchDTO {
  id: string;
  name: string;
  filters: SearchFilters;
}

/** GET /api/pages */
export interface DocsHomeDTO {
  pages: Array<{
    id: string;
    title: string;
    editedAt: string;
    updatedBy: { name: string } | null;
    project: { key: string; name: string; color: string };
  }>;
  /** How many pages each project has, by project id */
  counts: Record<string, number>;
}

/** GET /api/projects/[key]/pages */
export interface PageListItem {
  id: string;
  parentId: string | null;
  title: string;
}

/** GET /api/pages/[id] */
export interface PageDTO extends PageListItem {
  content: PageContent;
  version: number;
  createdAt: string;
  editedAt: string;
  /** Null when the account was deleted */
  createdBy: { name: string } | null;
  updatedBy: { name: string } | null;
}

/** An editor document, or a piece of one */
export interface PageContent {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: PageContent[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

/** GET /api/reports */
export interface ReportData {
  projects: Array<{ id: string; key: string; name: string; color: string }>;
  activeProject: { id: string; key: string; name: string } | null;
  sprints: Array<{ id: string; name: string; status: string }>;
  selectedSprintId: string | null;
  burndown: Array<{ date: string; ideal: number; actual: number | null; completed: number | null }>;
  velocity: Array<{ name: string; fullName: string; status: string; committed: number; completed: number }>;
  workload: Array<{ name: string; color: string; open: number; blocked: number; inProgress: number; done: number; points: number }>;
  statusBreakdown: Array<{ name: string; color: string; count: number }>;
  openByPriority: MetricBar[];
  openByType: MetricBar[];
  openAges: MetricBar[];
  /** Minutes logged in the last 30 days */
  loggedByPerson: MetricBar[];
  recent: RecentMetrics;
  /** Times tickets were created and completed in the last 12 weeks. The browser groups them by local week. */
  flow: { created: string[]; completed: string[] };
  /** Due dates of open tickets. The browser knows which day it is for the user. */
  openDueDates: string[];
  summary: {
    total: number;
    done: number;
    open: number;
    blocked: number;
    totalPoints: number;
    donePoints: number;
    completionRate: number;
  };
}

/** GET /api/forms/public/[slug] */
export interface PublicForm {
  slug: string;
  title: string;
  description: string;
  defaultType: string;
  defaultPriority: string;
  fields: Array<{ name: string; label: string; type: string; required?: boolean }>;
  project: { key: string; name: string; color: string };
}
