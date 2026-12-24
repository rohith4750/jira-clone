import { UserRole, StatusCategory, TicketType, TicketPriority, SprintStatus, ReleaseStatus, TicketLinkType } from "@prisma/client";

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  department: string;
  avatarColor: string;
  isActive: boolean;
  createdAt?: string;
  /** The projects they were given access to. Only admins receive this. */
  projectIds?: string[];
  _count?: {
    assignedTickets?: number;
    reportedTickets?: number;
  };
}

export interface WorkflowStatusDTO {
  id: string;
  projectId: string;
  name: string;
  key: string;
  category: StatusCategory;
  color: string;
  order: number;
  wipLimit: number | null;
  isDefault: boolean;
}

export interface LabelDTO {
  id: string;
  projectId: string;
  name: string;
  color: string;
}

export interface ReleaseDTO {
  id: string;
  projectId: string;
  name: string;
  description: string;
  status: ReleaseStatus;
  releaseDate: string | null;
  releasedAt: string | null;
  stats?: {
    total: number;
    done: number;
    inProgress: number;
    todo: number;
    points: number;
    completedPoints: number;
  };
}

export interface SprintDTO {
  id: string;
  projectId: string;
  name: string;
  goal: string;
  status: SprintStatus;
  order: number;
  startDate: string | null;
  endDate: string | null;
  completedAt: string | null;
  stats?: {
    total: number;
    done: number;
    totalPoints: number;
    completedPoints: number;
  };
}

export interface BlockerInfo {
  id: string;
  key: string;
  title: string;
  statusName: string;
}

export interface TicketCardDTO {
  id: string;
  number: number;
  key: string;
  projectId: string;
  project?: { id: string; key: string; name: string; color: string };
  title: string;
  description: string;
  type: TicketType;
  priority: TicketPriority;
  statusId: string;
  status: WorkflowStatusDTO;
  sprintId: string | null;
  sprint?: { id: string; name: string; status: SprintStatus } | null;
  epicId: string | null;
  epic?: { id: string; key: string; title: string; priority: TicketPriority } | null;
  parentId: string | null;
  parent?: { id: string; key: string; title: string } | null;
  releaseId: string | null;
  release?: { id: string; name: string; status: ReleaseStatus } | null;
  assigneeId: string | null;
  assignee: SafeUser | null;
  assignees?: Array<{ user: SafeUser }>;
  reporterId: string;
  reporter?: SafeUser;
  storyPoints: number | null;
  originalEstimateMins: number | null;
  rank: number;
  dueDate: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  labels: Array<{ label: LabelDTO }>;
  isBlocked: boolean;
  blockers: BlockerInfo[];
  _count: {
    comments: number;
    attachments: number;
    subtasks: number;
    githubLinks: number;
  };
  subtaskDoneCount?: number;
}

export interface TicketDetailDTO extends TicketCardDTO {
  customFieldValues: Array<{ fieldId: string; value: string }>;
  subtasks: Array<{
    id: string;
    key: string;
    title: string;
    type: TicketType;
    priority: TicketPriority;
    storyPoints: number | null;
    status: WorkflowStatusDTO;
    assignee: SafeUser | null;
    assignees?: Array<{ user: SafeUser }>;
    labels: Array<{ label: LabelDTO }>;
  }>;
  outgoingLinks: Array<{
    id: string;
    type: TicketLinkType;
    targetTicket: {
      id: string;
      key: string;
      title: string;
      type: TicketType;
      status: WorkflowStatusDTO;
      assignee: SafeUser | null;
    };
  }>;
  incomingLinks: Array<{
    id: string;
    type: TicketLinkType;
    sourceTicket: {
      id: string;
      key: string;
      title: string;
      type: TicketType;
      status: WorkflowStatusDTO;
      assignee: SafeUser | null;
    };
  }>;
  comments: Array<{
    id: string;
    body: string;
    mentions: string;
    createdAt: string;
    updatedAt: string;
    author: SafeUser;
  }>;
  attachments: Array<{
    id: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: string;
    uploader: SafeUser;
  }>;
  githubLinks: Array<{
    id: string;
    kind: "COMMIT" | "PR";
    externalId: string;
    title: string;
    url: string;
    branch: string | null;
    author: string;
    status: "OPEN" | "MERGED" | "CLOSED" | "COMMITTED";
    createdAt: string;
  }>;
  activityLogs: Array<{
    id: string;
    action: string;
    field: string | null;
    oldValue: string | null;
    newValue: string | null;
    createdAt: string;
    actor: SafeUser;
  }>;
}

export interface ProjectSummaryDTO {
  id: string;
  key: string;
  name: string;
  description: string;
  color: string;
  /** The signed-in user's role in this project */
  myRole: UserRole;
  leadId: string;
  lead: SafeUser;
  ticketSeq: number;
  githubRepo: string | null;
  createdAt: string;
  statuses: WorkflowStatusDTO[];
  stats: {
    totalTickets: number;
    doneTickets: number;
    inProgressTickets: number;
    blockedTickets: number;
    activeSprintName: string | null;
    progressPct: number;
  };
}
