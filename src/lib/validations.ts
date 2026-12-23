import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  title: z.string().max(80).optional(),
  department: z.string().max(80).optional(),
});

export const createUserSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  role: z.enum(["ADMIN", "MANAGER", "MEMBER", "VIEWER"]).default("MEMBER"),
  title: z.string().max(80).default("Team Member"),
  department: z.string().max(80).default("Engineering"),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").optional(),
  role: z.enum(["ADMIN", "MANAGER", "MEMBER", "VIEWER"]).optional(),
  title: z.string().max(80).optional(),
  department: z.string().max(80).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isActive: z.boolean().optional(),
});

export const createProjectSchema = z.object({
  name: z.string().min(2, "Project name is required").max(80),
  key: z
    .string()
    .min(2)
    .max(8)
    .regex(/^[A-Z][A-Z0-9]*$/, "Key must be uppercase letters/numbers starting with a letter"),
  description: z.string().max(500).optional().default(""),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#4f46e5"),
  leadId: z.string().optional(),
  preset: z.enum(["pyticket", "kanban", "product"]).optional().default("pyticket"),
});

export const updateProjectSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  description: z.string().max(500).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  leadId: z.string().optional(),
  githubRepo: z.string().max(150).nullable().optional(),
  githubWebhookSecret: z.string().max(120).nullable().optional(),
  slackWebhookUrl: z.string().max(400).nullable().optional(),
  slackChannel: z.string().max(80).nullable().optional(),
  slackEnabled: z.boolean().optional(),
  slackEvents: z.array(z.string()).optional(),
});

export const createStatusSchema = z.object({
  name: z.string().min(1).max(40),
  category: z.enum(["TODO", "IN_PROGRESS", "DONE"]).default("IN_PROGRESS"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#2563eb"),
  wipLimit: z.number().int().min(1).max(100).nullable().optional(),
});

export const updateStatusSchema = z.object({
  name: z.string().min(1).max(40).optional(),
  category: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  order: z.number().int().min(0).optional(),
  wipLimit: z.number().int().min(1).max(100).nullable().optional(),
});

export const createWorkflowRuleSchema = z.object({
  fromStatusId: z.string().nullable().optional(),
  toStatusId: z.string(),
  requiredRole: z.enum(["ADMIN", "MANAGER", "MEMBER", "VIEWER"]).nullable().optional(),
  requireAssignee: z.boolean().optional().default(false),
  requireComment: z.boolean().optional().default(false),
  description: z.string().max(200).optional().default(""),
});

export const createTicketSchema = z.object({
  projectId: z.string(),
  title: z.string().min(2, "Title is required").max(200),
  description: z.string().max(10000).optional().default(""),
  type: z.enum(["EPIC", "STORY", "TASK", "BUG", "SUBTASK"]).default("TASK"),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  statusId: z.string().optional(),
  sprintId: z.string().nullable().optional(),
  epicId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  releaseId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  assigneeIds: z.array(z.string()).optional(),
  storyPoints: z.number().int().min(0).max(100).nullable().optional(),
  dueDate: z.string().nullable().optional(),
  labelIds: z.array(z.string()).optional(),
});

export const updateTicketSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  description: z.string().max(10000).optional(),
  type: z.enum(["EPIC", "STORY", "TASK", "BUG", "SUBTASK"]).optional(),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).optional(),
  statusId: z.string().optional(),
  sprintId: z.string().nullable().optional(),
  epicId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  releaseId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  assigneeIds: z.array(z.string()).optional(),
  storyPoints: z.number().int().min(0).max(100).nullable().optional(),
  rank: z.number().optional(),
  dueDate: z.string().nullable().optional(),
  labelIds: z.array(z.string()).optional(),
  transitionComment: z.string().max(2000).optional(),
});

export const createLinkSchema = z.object({
  targetTicketKey: z.string().min(1),
  type: z.enum(["BLOCKS", "DUPLICATES", "RELATES_TO"]),
});

export const createCommentSchema = z.object({
  body: z.string().min(1, "Comment cannot be empty").max(5000),
});

export const createSprintSchema = z.object({
  name: z.string().min(2).max(80),
  goal: z.string().max(400).optional().default(""),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
});

export const updateSprintSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  goal: z.string().max(400).optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  status: z.enum(["PLANNED", "ACTIVE", "COMPLETED"]).optional(),
});

export const completeSprintSchema = z.object({
  moveTo: z.enum(["BACKLOG", "NEXT_SPRINT", "NEW_SPRINT"]),
  targetSprintId: z.string().optional(),
  newSprintName: z.string().min(2).max(80).optional(),
});

export const createReleaseSchema = z.object({
  name: z.string().min(1).max(60),
  description: z.string().max(600).optional().default(""),
  releaseDate: z.string().nullable().optional(),
});

export const updateReleaseSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  description: z.string().max(600).optional(),
  status: z.enum(["UNRELEASED", "RELEASED", "ARCHIVED"]).optional(),
  releaseDate: z.string().nullable().optional(),
});

export const createAutomationSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(300).optional().default(""),
  triggerEvent: z.enum([
    "TICKET_CREATED",
    "STATUS_CHANGED",
    "PRIORITY_CHANGED",
    "COMMENT_ADDED",
    "SUBTASK_COMPLETED",
  ]),
  conditionField: z.string().nullable().optional(),
  conditionValue: z.string().nullable().optional(),
  actionType: z.enum([
    "NOTIFY_USER",
    "ASSIGN_USER",
    "SET_PRIORITY",
    "POST_SLACK",
    "MOVE_PARENT_TO_STATUS",
  ]),
  actionValue: z.string().min(1),
  enabled: z.boolean().optional().default(true),
});

export const createFormSchema = z.object({
  title: z.string().min(2).max(100),
  description: z.string().max(500).optional().default(""),
  defaultType: z.enum(["EPIC", "STORY", "TASK", "BUG"]).default("BUG"),
  defaultPriority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  fieldsJson: z.string().optional(),
  enabled: z.boolean().optional().default(true),
});

export const createGithubLinkSchema = z.object({
  kind: z.enum(["COMMIT", "PR"]),
  externalId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  url: z.string().url("Enter a valid URL"),
  branch: z.string().max(120).optional(),
  author: z.string().min(1).max(80),
  status: z.enum(["OPEN", "MERGED", "CLOSED", "COMMITTED"]).default("OPEN"),
});
