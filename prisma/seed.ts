import { PrismaClient, StatusCategory, TicketPriority, TicketType, UserRole, SprintStatus, ReleaseStatus, TicketLinkType, GithubLinkKind, GithubLinkStatus, NotificationType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { subDays, addDays } from "date-fns";
import { getSeedPassword } from "./seed-password";

const prisma = new PrismaClient();

async function main() {
  const seedPassword = getSeedPassword();
  console.log("🌱 Seeding PyTicket by Pycube database...");

  // Clean existing records in reverse dependency order for idempotent re-seeding
  await prisma.slackLog.deleteMany();
  await prisma.githubLink.deleteMany();
  await prisma.emailOutbox.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.attachment.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.ticketLink.deleteMany();
  await prisma.ticketLabel.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.label.deleteMany();
  await prisma.release.deleteMany();
  await prisma.sprintSnapshot.deleteMany();
  await prisma.sprint.deleteMany();
  await prisma.workflowRule.deleteMany();
  await prisma.workflowStatus.deleteMany();
  await prisma.automationRule.deleteMany();
  await prisma.intakeForm.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash(seedPassword, 10);

  // -------------------------------------------------------------------------
  // 1. Users & Roles
  // -------------------------------------------------------------------------
  const admin = await prisma.user.create({
    data: {
      name: "Rohith Telidevara",
      email: "rohithtelidevara@gmail.com",
      passwordHash,
      role: UserRole.ADMIN,
      title: "Administrator",
      department: "Engineering",
      avatarColor: "#4f46e5",
    },
  });

  const manager = await prisma.user.create({
    data: {
      name: "Rohith",
      email: "rohith4750@gmail.com",
      passwordHash,
      role: UserRole.MANAGER,
      title: "Project Manager",
      department: "Product",
      avatarColor: "#7c3aed",
    },
  });

  const dev1 = admin;
  const dev2 = manager;
  const qa = manager;
  const viewer = admin;

  const allUsers = [admin, manager];

  // -------------------------------------------------------------------------
  // 2. Projects
  // -------------------------------------------------------------------------
  const pytProject = await prisma.project.create({
    data: {
      key: "PYT",
      name: "PyTicket Core",
      description: "Flagship issue tracking, sprint planning, custom workflows, and analytics platform for Pycube teams.",
      color: "#4f46e5",
      leadId: admin.id,
      githubRepo: "pycube/pyticket-core",
      githubWebhookSecret: "whsec_pycube_demo_secret",
      slackChannel: "#pyticket-core",
      slackEnabled: true,
      slackEvents: JSON.stringify(["TICKET_CREATED", "STATUS_CHANGED", "RELEASED", "BLOCKED"]),
      ticketSeq: 22,
    },
  });

  const pywProject = await prisma.project.create({
    data: {
      key: "PYW",
      name: "Pycube Cloud Portal",
      description: "Customer self-service portal, asset telemetry dashboard, and SSO gateway with a custom 6-stage workflow.",
      color: "#0891b2",
      leadId: manager.id,
      githubRepo: "pycube/cloud-portal",
      slackChannel: "#cloud-portal",
      slackEnabled: true,
      slackEvents: JSON.stringify(["STATUS_CHANGED", "RELEASED"]),
      ticketSeq: 8,
    },
  });

  for (const user of allUsers) {
    await prisma.projectMember.create({
      data: { projectId: pytProject.id, userId: user.id, role: user.role },
    });
    await prisma.projectMember.create({
      data: { projectId: pywProject.id, userId: user.id, role: user.role },
    });
  }

  // -------------------------------------------------------------------------
  // 3. Workflows (Standard 5-stage for PYT, Custom 6-stage for PYW!)
  // -------------------------------------------------------------------------
  const pytTodo = await prisma.workflowStatus.create({
    data: { projectId: pytProject.id, name: "To Do", key: "todo", category: StatusCategory.TODO, color: "#64748b", order: 0, isDefault: true },
  });
  const pytInProgress = await prisma.workflowStatus.create({
    data: { projectId: pytProject.id, name: "In Progress", key: "in_progress", category: StatusCategory.IN_PROGRESS, color: "#2563eb", order: 1, wipLimit: 6 },
  });
  const pytInReview = await prisma.workflowStatus.create({
    data: { projectId: pytProject.id, name: "In Review", key: "in_review", category: StatusCategory.IN_PROGRESS, color: "#7c3aed", order: 2, wipLimit: 4 },
  });
  const pytTesting = await prisma.workflowStatus.create({
    data: { projectId: pytProject.id, name: "Testing", key: "testing", category: StatusCategory.IN_PROGRESS, color: "#d97706", order: 3, wipLimit: 4 },
  });
  const pytDone = await prisma.workflowStatus.create({
    data: { projectId: pytProject.id, name: "Done", key: "done", category: StatusCategory.DONE, color: "#059669", order: 4 },
  });

  // Transition rule example for PYT
  await prisma.workflowRule.create({
    data: {
      projectId: pytProject.id,
      fromStatusId: pytInProgress.id,
      toStatusId: pytDone.id,
      requiredRole: UserRole.MANAGER,
      description: "Only Managers or Admins can skip Review & Testing directly to Done.",
    },
  });
  await prisma.workflowRule.create({
    data: {
      projectId: pytProject.id,
      fromStatusId: null,
      toStatusId: pytInProgress.id,
      requireAssignee: true,
      description: "Tickets must have an assignee before entering In Progress.",
    },
  });

  // PYW Custom 6-column workflow
  const pywBacklog = await prisma.workflowStatus.create({
    data: { projectId: pywProject.id, name: "Backlog", key: "backlog", category: StatusCategory.TODO, color: "#64748b", order: 0, isDefault: true },
  });
  const pywDesign = await prisma.workflowStatus.create({
    data: { projectId: pywProject.id, name: "Design", key: "design", category: StatusCategory.IN_PROGRESS, color: "#ec4899", order: 1, wipLimit: 3 },
  });
  const pywDev = await prisma.workflowStatus.create({
    data: { projectId: pywProject.id, name: "Dev", key: "dev", category: StatusCategory.IN_PROGRESS, color: "#2563eb", order: 2, wipLimit: 5 },
  });
  const pywReview = await prisma.workflowStatus.create({
    data: { projectId: pywProject.id, name: "Code Review", key: "code_review", category: StatusCategory.IN_PROGRESS, color: "#7c3aed", order: 3, wipLimit: 4 },
  });
  const pywQA = await prisma.workflowStatus.create({
    data: { projectId: pywProject.id, name: "QA", key: "qa", category: StatusCategory.IN_PROGRESS, color: "#f59e0b", order: 4, wipLimit: 4 },
  });
  const pywDeployed = await prisma.workflowStatus.create({
    data: { projectId: pywProject.id, name: "Deployed", key: "deployed", category: StatusCategory.DONE, color: "#059669", order: 5 },
  });

  // -------------------------------------------------------------------------
  // 4. Labels
  // -------------------------------------------------------------------------
  const lblBackend = await prisma.label.create({ data: { projectId: pytProject.id, name: "backend", color: "#2563eb" } });
  const lblFrontend = await prisma.label.create({ data: { projectId: pytProject.id, name: "frontend", color: "#7c3aed" } });
  const lblSecurity = await prisma.label.create({ data: { projectId: pytProject.id, name: "security", color: "#dc2626" } });
  const lblUx = await prisma.label.create({ data: { projectId: pytProject.id, name: "ux-polish", color: "#ec4899" } });
  const lblPerf = await prisma.label.create({ data: { projectId: pytProject.id, name: "performance", color: "#d97706" } });
  const lblApi = await prisma.label.create({ data: { projectId: pytProject.id, name: "api", color: "#0891b2" } });

  // -------------------------------------------------------------------------
  // 5. Releases
  // -------------------------------------------------------------------------
  const now = new Date();
  const rel1 = await prisma.release.create({
    data: {
      projectId: pytProject.id,
      name: "v1.0.0",
      description: "Initial PyTicket launch: auth, RBAC, projects, board with drag & drop, and ticket history.",
      status: ReleaseStatus.RELEASED,
      releaseDate: subDays(now, 14),
      releasedAt: subDays(now, 14),
    },
  });
  const rel2 = await prisma.release.create({
    data: {
      projectId: pytProject.id,
      name: "v1.1.0",
      description: "Agile expansion: Backlog & Sprints, Epics/Subtasks, Linked Tickets with Blocked labels, and Burndown Reports.",
      status: ReleaseStatus.UNRELEASED,
      releaseDate: addDays(now, 10),
    },
  });
  const rel3 = await prisma.release.create({
    data: {
      projectId: pytProject.id,
      name: "v2.0.0",
      description: "Enterprise automation: Custom workflows per project, GitHub/Slack integrations, Automation rules & Intake forms.",
      status: ReleaseStatus.UNRELEASED,
      releaseDate: addDays(now, 35),
    },
  });

  await prisma.release.create({
    data: {
      projectId: pywProject.id,
      name: "v3.2.0",
      description: "SSO gateway refresh & telemetry live stream.",
      status: ReleaseStatus.UNRELEASED,
      releaseDate: addDays(now, 18),
    },
  });

  // -------------------------------------------------------------------------
  // 6. Sprints + Burndown Snapshots
  // -------------------------------------------------------------------------
  const sprint1 = await prisma.sprint.create({
    data: {
      projectId: pytProject.id,
      name: "Sprint 1 — Foundation",
      goal: "Ship authentication, roles, project setup, and core Kanban drag-and-drop board.",
      status: SprintStatus.COMPLETED,
      order: 1,
      startDate: subDays(now, 28),
      endDate: subDays(now, 14),
      completedAt: subDays(now, 14),
    },
  });

  const sprint2 = await prisma.sprint.create({
    data: {
      projectId: pytProject.id,
      name: "Sprint 2 — Velocity & Links",
      goal: "Deliver sprint planning, blocking ticket links, reports, and GitHub/Slack notifications.",
      status: SprintStatus.ACTIVE,
      order: 2,
      startDate: subDays(now, 7),
      endDate: addDays(now, 7),
    },
  });

  const sprint3 = await prisma.sprint.create({
    data: {
      projectId: pytProject.id,
      name: "Sprint 3 — Automation & Forms",
      goal: "Build workflow automation engine, public intake forms, and advanced search presets.",
      status: SprintStatus.PLANNED,
      order: 3,
      startDate: addDays(now, 8),
      endDate: addDays(now, 22),
    },
  });

  const pywSprint1 = await prisma.sprint.create({
    data: {
      projectId: pywProject.id,
      name: "Portal Sprint 14",
      goal: "Complete SSO handshake & telemetry chart optimizations.",
      status: SprintStatus.ACTIVE,
      order: 1,
      startDate: subDays(now, 5),
      endDate: addDays(now, 9),
    },
  });

  // Realistic Sprint 2 burndown snapshots
  const burndownData = [
    { dayOffset: -7, total: 42, completed: 0, remaining: 42 },
    { dayOffset: -6, total: 42, completed: 3, remaining: 39 },
    { dayOffset: -5, total: 45, completed: 8, remaining: 37 },
    { dayOffset: -4, total: 45, completed: 11, remaining: 34 },
    { dayOffset: -3, total: 45, completed: 16, remaining: 29 },
    { dayOffset: -2, total: 45, completed: 19, remaining: 26 },
    { dayOffset: -1, total: 45, completed: 21, remaining: 24 },
    { dayOffset: 0, total: 45, completed: 24, remaining: 21 },
  ];
  for (const snap of burndownData) {
    const d = subDays(now, -snap.dayOffset);
    d.setHours(0, 0, 0, 0);
    await prisma.sprintSnapshot.create({
      data: {
        sprintId: sprint2.id,
        date: d,
        totalPoints: snap.total,
        completedPoints: snap.completed,
        remainingPoints: snap.remaining,
      },
    });
  }

  // -------------------------------------------------------------------------
  // 7. Epics for PYT
  // -------------------------------------------------------------------------
  const epic1 = await prisma.ticket.create({
    data: {
      number: 1,
      key: "PYT-1",
      projectId: pytProject.id,
      title: "Core Platform & Custom Workflows",
      description: "Build the foundational auth, RBAC, multi-project engine, and configurable status workflows for Pycube teams.",
      type: TicketType.EPIC,
      priority: TicketPriority.HIGH,
      statusId: pytInProgress.id,
      releaseId: rel1.id,
      assigneeId: admin.id,
      reporterId: manager.id,
      storyPoints: 21,
      rank: 1,
    },
  });

  const epic2 = await prisma.ticket.create({
    data: {
      number: 2,
      key: "PYT-2",
      projectId: pytProject.id,
      title: "Agile Planning, Links & Burndown Reports",
      description: "Full sprint lifecycle management, blocking/duplicate ticket links with red Blocked badges, and executive reporting.",
      type: TicketType.EPIC,
      priority: TicketPriority.CRITICAL,
      statusId: pytInProgress.id,
      releaseId: rel2.id,
      assigneeId: manager.id,
      reporterId: admin.id,
      storyPoints: 21,
      rank: 2,
    },
  });

  const epic3 = await prisma.ticket.create({
    data: {
      number: 3,
      key: "PYT-3",
      projectId: pytProject.id,
      title: "Integrations, Automations & Intake Forms",
      description: "Connect GitHub PRs/commits, Slack notifications, trigger-action automation rules, and shareable intake forms.",
      type: TicketType.EPIC,
      priority: TicketPriority.MEDIUM,
      statusId: pytTodo.id,
      releaseId: rel3.id,
      assigneeId: dev2.id,
      reporterId: manager.id,
      storyPoints: 13,
      rank: 3,
    },
  });

  // -------------------------------------------------------------------------
  // 8. Sprint 1 Completed Tickets (PYT-4 to PYT-6)
  // -------------------------------------------------------------------------
  await prisma.ticket.create({
    data: {
      number: 4,
      key: "PYT-4",
      projectId: pytProject.id,
      title: "Implement JWT session auth & bcrypt password hashing",
      description: "Secure HttpOnly cookie sessions with jose HS256 signing, role refresh on every request, and middleware protection.",
      type: TicketType.STORY,
      priority: TicketPriority.CRITICAL,
      statusId: pytDone.id,
      sprintId: sprint1.id,
      epicId: epic1.id,
      releaseId: rel1.id,
      assigneeId: dev2.id,
      reporterId: admin.id,
      storyPoints: 8,
      rank: 1,
      resolvedAt: subDays(now, 18),
      labels: { create: [{ labelId: lblSecurity.id }, { labelId: lblBackend.id }] },
    },
  });

  await prisma.ticket.create({
    data: {
      number: 5,
      key: "PYT-5",
      projectId: pytProject.id,
      title: "Build role permissions matrix & Users screen",
      description: "Support Admin, Manager, Member, and Viewer roles with server-side guards and an interactive Users & Roles management UI.",
      type: TicketType.STORY,
      priority: TicketPriority.HIGH,
      statusId: pytDone.id,
      sprintId: sprint1.id,
      epicId: epic1.id,
      releaseId: rel1.id,
      assigneeId: dev1.id,
      reporterId: manager.id,
      storyPoints: 5,
      rank: 2,
      resolvedAt: subDays(now, 16),
      labels: { create: [{ labelId: lblFrontend.id }, { labelId: lblSecurity.id }] },
    },
  });

  await prisma.ticket.create({
    data: {
      number: 6,
      key: "PYT-6",
      projectId: pytProject.id,
      title: "Drag-and-drop Kanban board with WIP limits",
      description: "Smooth column drag-and-drop using @dnd-kit, optimistic UI updates, column WIP limit warnings, and quick ticket creation.",
      type: TicketType.STORY,
      priority: TicketPriority.HIGH,
      statusId: pytDone.id,
      sprintId: sprint1.id,
      epicId: epic1.id,
      releaseId: rel1.id,
      assigneeId: dev1.id,
      reporterId: manager.id,
      storyPoints: 8,
      rank: 3,
      resolvedAt: subDays(now, 14),
      labels: { create: [{ labelId: lblFrontend.id }, { labelId: lblUx.id }] },
    },
  });

  // -------------------------------------------------------------------------
  // 9. Active Sprint 2 Tickets (PYT-7 to PYT-15)
  // -------------------------------------------------------------------------
  const t7 = await prisma.ticket.create({
    data: {
      number: 7,
      key: "PYT-7",
      projectId: pytProject.id,
      title: "Fix PostgreSQL connection pool spike during bulk sprint move",
      description: "Completing a sprint with 50+ unfinished tickets spawns parallel updates causing transient connection exhaustion. Switch to batched Prisma `$transaction`.",
      type: TicketType.BUG,
      priority: TicketPriority.CRITICAL,
      statusId: pytInProgress.id,
      sprintId: sprint2.id,
      epicId: epic2.id,
      releaseId: rel2.id,
      assigneeId: dev2.id,
      reporterId: qa.id,
      storyPoints: 5,
      rank: 1,
      dueDate: addDays(now, 2),
      labels: { create: [{ labelId: lblBackend.id }, { labelId: lblPerf.id }] },
    },
  });

  const t8 = await prisma.ticket.create({
    data: {
      number: 8,
      key: "PYT-8",
      projectId: pytProject.id,
      title: "Sprint completion rollout & unfinished ticket migration",
      description: "Allow managers to complete an active sprint and automatically move incomplete tickets to the next planned sprint, a new sprint, or the backlog.",
      type: TicketType.STORY,
      priority: TicketPriority.HIGH,
      statusId: pytTodo.id,
      sprintId: sprint2.id,
      epicId: epic2.id,
      releaseId: rel2.id,
      assigneeId: dev1.id,
      reporterId: manager.id,
      storyPoints: 8,
      rank: 2,
      dueDate: addDays(now, 4),
      labels: { create: [{ labelId: lblBackend.id }, { labelId: lblFrontend.id }] },
    },
  });

  const t9 = await prisma.ticket.create({
    data: {
      number: 9,
      key: "PYT-9",
      projectId: pytProject.id,
      title: "Add red 'Blocked' badge and dependency graph warnings",
      description: "Surface a high-contrast red Blocked label on board cards, backlog rows, and ticket drawers whenever an unresolved ticket blocks the item.",
      type: TicketType.STORY,
      priority: TicketPriority.HIGH,
      statusId: pytInReview.id,
      sprintId: sprint2.id,
      epicId: epic2.id,
      releaseId: rel2.id,
      assigneeId: dev1.id,
      reporterId: manager.id,
      storyPoints: 5,
      rank: 3,
      dueDate: addDays(now, 3),
      labels: { create: [{ labelId: lblFrontend.id }, { labelId: lblUx.id }] },
    },
  });

  const t10 = await prisma.ticket.create({
    data: {
      number: 10,
      key: "PYT-10",
      projectId: pytProject.id,
      title: "Real-time burndown & velocity report calculations",
      description: "Compute ideal vs actual remaining story points from SprintSnapshot rows, plus completed points per sprint and open workload per team member.",
      type: TicketType.STORY,
      priority: TicketPriority.HIGH,
      statusId: pytTesting.id,
      sprintId: sprint2.id,
      epicId: epic2.id,
      releaseId: rel2.id,
      assigneeId: qa.id,
      reporterId: admin.id,
      storyPoints: 5,
      rank: 4,
      dueDate: addDays(now, 5),
      labels: { create: [{ labelId: lblBackend.id }, { labelId: lblFrontend.id }] },
    },
  });

  const t11 = await prisma.ticket.create({
    data: {
      number: 11,
      key: "PYT-11",
      projectId: pytProject.id,
      title: "Add @mention autocomplete inside ticket comments",
      description: "Typing @ inside the comment composer should filter team members and automatically generate in-app notifications and email outbox records.",
      type: TicketType.TASK,
      priority: TicketPriority.MEDIUM,
      statusId: pytDone.id,
      sprintId: sprint2.id,
      epicId: epic2.id,
      releaseId: rel2.id,
      assigneeId: dev1.id,
      reporterId: manager.id,
      storyPoints: 3,
      rank: 5,
      resolvedAt: subDays(now, 2),
      labels: { create: [{ labelId: lblFrontend.id }, { labelId: lblUx.id }] },
    },
  });

  const t12 = await prisma.ticket.create({
    data: {
      number: 12,
      key: "PYT-12",
      projectId: pytProject.id,
      title: "File attachment preview & safe download headers",
      description: "Support drag-and-drop uploads up to 10MB with image thumbnails, UUID disk filenames, MIME validation, and X-Content-Type-Options: nosniff.",
      type: TicketType.STORY,
      priority: TicketPriority.MEDIUM,
      statusId: pytDone.id,
      sprintId: sprint2.id,
      epicId: epic1.id,
      releaseId: rel2.id,
      assigneeId: dev2.id,
      reporterId: admin.id,
      storyPoints: 5,
      rank: 6,
      resolvedAt: subDays(now, 3),
      labels: { create: [{ labelId: lblBackend.id }, { labelId: lblSecurity.id }] },
    },
  });

  const t13 = await prisma.ticket.create({
    data: {
      number: 13,
      key: "PYT-13",
      projectId: pytProject.id,
      title: "Global Cmd+K search command palette across all projects",
      description: "Instant keyboard-driven search finding tickets by key, title, description, or comment with jump-to-ticket navigation.",
      type: TicketType.TASK,
      priority: TicketPriority.MEDIUM,
      statusId: pytInProgress.id,
      sprintId: sprint2.id,
      epicId: epic2.id,
      releaseId: rel2.id,
      assigneeId: dev1.id,
      reporterId: manager.id,
      storyPoints: 3,
      rank: 7,
      dueDate: addDays(now, 6),
      labels: { create: [{ labelId: lblFrontend.id }, { labelId: lblUx.id }] },
    },
  });

  const t14 = await prisma.ticket.create({
    data: {
      number: 14,
      key: "PYT-14",
      projectId: pytProject.id,
      title: "Verify dark-mode contrast on critical priority badges",
      description: "Several red/orange pills need higher foreground contrast in dark theme to meet WCAG AA standards.",
      type: TicketType.BUG,
      priority: TicketPriority.LOW,
      statusId: pytTesting.id,
      sprintId: sprint2.id,
      epicId: epic1.id,
      releaseId: rel2.id,
      assigneeId: qa.id,
      reporterId: manager.id,
      storyPoints: 2,
      rank: 8,
      labels: { create: [{ labelId: lblUx.id }] },
    },
  });

  const t15 = await prisma.ticket.create({
    data: {
      number: 15,
      key: "PYT-15",
      projectId: pytProject.id,
      title: "GitHub webhook signature verification & PR sync",
      description: "Ingest GitHub push and pull_request events, parse ticket keys like PYT-12 from commit messages and branch names, and attach them automatically.",
      type: TicketType.STORY,
      priority: TicketPriority.HIGH,
      statusId: pytInReview.id,
      sprintId: sprint2.id,
      epicId: epic3.id,
      releaseId: rel2.id,
      assigneeId: dev2.id,
      reporterId: admin.id,
      storyPoints: 5,
      rank: 9,
      labels: { create: [{ labelId: lblApi.id }, { labelId: lblBackend.id }] },
    },
  });

  // Subtasks under PYT-9 (showing progress bars!)
  await prisma.ticket.createMany({
    data: [
      {
        number: 16,
        key: "PYT-16",
        projectId: pytProject.id,
        title: "Compute active blocker count in ticket API query",
        description: "Return isBlocked boolean and blocker key array on board and backlog endpoints.",
        type: TicketType.SUBTASK,
        priority: TicketPriority.HIGH,
        statusId: pytDone.id,
        sprintId: sprint2.id,
        parentId: t9.id,
        assigneeId: dev2.id,
        reporterId: dev1.id,
        storyPoints: 1,
        rank: 1,
        resolvedAt: subDays(now, 1),
      },
      {
        number: 17,
        key: "PYT-17",
        projectId: pytProject.id,
        title: "Render red Blocked badge with tooltip on board cards",
        description: "Display tooltip listing the blocking ticket keys on hover.",
        type: TicketType.SUBTASK,
        priority: TicketPriority.MEDIUM,
        statusId: pytDone.id,
        sprintId: sprint2.id,
        parentId: t9.id,
        assigneeId: dev1.id,
        reporterId: dev1.id,
        storyPoints: 1,
        rank: 2,
        resolvedAt: subDays(now, 1),
      },
      {
        number: 18,
        key: "PYT-18",
        projectId: pytProject.id,
        title: "Add E2E regression test for resolving blocking ticket",
        description: "Ensure red badge clears automatically once blocking issue moves to Done.",
        type: TicketType.SUBTASK,
        priority: TicketPriority.MEDIUM,
        statusId: pytInProgress.id,
        sprintId: sprint2.id,
        parentId: t9.id,
        assigneeId: qa.id,
        reporterId: dev1.id,
        storyPoints: 2,
        rank: 3,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 10. Sprint 3 Planned & Backlog Tickets (PYT-19 to PYT-22)
  // -------------------------------------------------------------------------
  const t19 = await prisma.ticket.create({
    data: {
      number: 19,
      key: "PYT-19",
      projectId: pytProject.id,
      title: "Build Slack webhook retry queue with exponential backoff",
      description: "Ensure transient Slack 429/5xx errors retry up to 3 times and log final delivery status in SlackLog.",
      type: TicketType.TASK,
      priority: TicketPriority.MEDIUM,
      statusId: pytTodo.id,
      sprintId: sprint3.id,
      epicId: epic3.id,
      releaseId: rel3.id,
      assigneeId: dev2.id,
      reporterId: admin.id,
      storyPoints: 5,
      rank: 1,
      labels: { create: [{ labelId: lblApi.id }] },
    },
  });

  await prisma.ticket.create({
    data: {
      number: 20,
      key: "PYT-20",
      projectId: pytProject.id,
      title: "Export sprint reports as formatted PDF & CSV",
      description: "Allow managers to download sprint metrics and open tickets per person directly from the Reports screen.",
      type: TicketType.STORY,
      priority: TicketPriority.LOW,
      statusId: pytTodo.id,
      sprintId: sprint3.id,
      epicId: epic2.id,
      releaseId: rel3.id,
      assigneeId: null,
      reporterId: manager.id,
      storyPoints: 3,
      rank: 2,
    },
  });

  const t21 = await prisma.ticket.create({
    data: {
      number: 21,
      key: "PYT-21",
      projectId: pytProject.id,
      title: "Duplicate bug report: spinner freezes during sprint move",
      description: "Reported by customer ops; appears identical to connection pool exhaustion in PYT-7.",
      type: TicketType.BUG,
      priority: TicketPriority.MEDIUM,
      statusId: pytTodo.id,
      sprintId: null,
      epicId: epic2.id,
      assigneeId: null,
      reporterId: viewer.id,
      storyPoints: 2,
      rank: 3,
    },
  });

  await prisma.ticket.create({
    data: {
      number: 22,
      key: "PYT-22",
      projectId: pytProject.id,
      title: "Public intake form embed widget for customer bug reports",
      description: "Provide an iframe snippet so Pycube customers can file bugs straight into PyTicket backlog without creating an account.",
      type: TicketType.STORY,
      priority: TicketPriority.MEDIUM,
      statusId: pytTodo.id,
      sprintId: null,
      epicId: epic3.id,
      releaseId: rel3.id,
      assigneeId: dev1.id,
      reporterId: manager.id,
      storyPoints: 5,
      rank: 4,
    },
  });

  // -------------------------------------------------------------------------
  // 11. Ticket Links (Creating REAL red Blocked badges!)
  // -------------------------------------------------------------------------
  await prisma.ticketLink.create({
    data: {
      sourceTicketId: t7.id, // PYT-7 blocks PYT-8
      targetTicketId: t8.id,
      type: TicketLinkType.BLOCKS,
      createdById: qa.id,
    },
  });
  await prisma.ticketLink.create({
    data: {
      sourceTicketId: t15.id, // PYT-15 blocks PYT-19
      targetTicketId: t19.id,
      type: TicketLinkType.BLOCKS,
      createdById: admin.id,
    },
  });
  await prisma.ticketLink.create({
    data: {
      sourceTicketId: t21.id, // PYT-21 duplicates PYT-7
      targetTicketId: t7.id,
      type: TicketLinkType.DUPLICATES,
      createdById: manager.id,
    },
  });
  await prisma.ticketLink.create({
    data: {
      sourceTicketId: t9.id,
      targetTicketId: t10.id,
      type: TicketLinkType.RELATES_TO,
      createdById: dev1.id,
    },
  });

  // -------------------------------------------------------------------------
  // 12. PYW Project Tickets (demonstrating custom 6-stage workflow!)
  // -------------------------------------------------------------------------
  await prisma.ticket.createMany({
    data: [
      {
        number: 1,
        key: "PYW-1",
        projectId: pywProject.id,
        title: "SAML 2.0 enterprise SSO login screen redesign",
        description: "Support Okta and Azure AD identity providers with clear setup guidance.",
        type: TicketType.STORY,
        priority: TicketPriority.HIGH,
        statusId: pywDesign.id,
        sprintId: pywSprint1.id,
        assigneeId: dev1.id,
        reporterId: manager.id,
        storyPoints: 5,
        rank: 1,
      },
      {
        number: 2,
        key: "PYW-2",
        projectId: pywProject.id,
        title: "Real-time RFID sensor telemetry WebSocket stream",
        description: "Stream warehouse asset pings into the cloud portal dashboard with < 200ms latency.",
        type: TicketType.STORY,
        priority: TicketPriority.CRITICAL,
        statusId: pywDev.id,
        sprintId: pywSprint1.id,
        assigneeId: dev2.id,
        reporterId: admin.id,
        storyPoints: 8,
        rank: 2,
      },
      {
        number: 3,
        key: "PYW-3",
        projectId: pywProject.id,
        title: "Audit export rate limiter for enterprise tenants",
        description: "Throttle heavy CSV exports to 5 requests per minute per tenant.",
        type: TicketType.TASK,
        priority: TicketPriority.MEDIUM,
        statusId: pywReview.id,
        sprintId: pywSprint1.id,
        assigneeId: dev2.id,
        reporterId: manager.id,
        storyPoints: 3,
        rank: 3,
      },
      {
        number: 4,
        key: "PYW-4",
        projectId: pywProject.id,
        title: "Verify mobile tablet layout on asset detail page",
        description: "Ensure barcode scanner overlay aligns neatly on iPad Mini viewports.",
        type: TicketType.BUG,
        priority: TicketPriority.MEDIUM,
        statusId: pywQA.id,
        sprintId: pywSprint1.id,
        assigneeId: qa.id,
        reporterId: manager.id,
        storyPoints: 2,
        rank: 4,
      },
      {
        number: 5,
        key: "PYW-5",
        projectId: pywProject.id,
        title: "Zero-downtime healthcheck endpoint for Kubernetes",
        description: "Add /api/healthz readiness and liveness checks wired to PostgreSQL.",
        type: TicketType.TASK,
        priority: TicketPriority.HIGH,
        statusId: pywDeployed.id,
        sprintId: pywSprint1.id,
        assigneeId: dev2.id,
        reporterId: admin.id,
        storyPoints: 3,
        rank: 5,
        resolvedAt: subDays(now, 1),
      },
      {
        number: 6,
        key: "PYW-6",
        projectId: pywProject.id,
        title: "Customer billing usage projection widget",
        description: "Forecast monthly active device tier based on trailing 30-day telemetry.",
        type: TicketType.STORY,
        priority: TicketPriority.LOW,
        statusId: pywBacklog.id,
        assigneeId: null,
        reporterId: manager.id,
        storyPoints: 5,
        rank: 6,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 13. Comments, GitHub Links, Activity Logs, Slack Logs, Notifications
  // -------------------------------------------------------------------------
  await prisma.comment.createMany({
    data: [
      {
        ticketId: t7.id,
        authorId: manager.id,
        body: "Reproduced consistently with 60 tickets during load test. @rohith — pool hits max=10 in under 400ms.",
        mentions: JSON.stringify(["rohith"]),
        createdAt: subDays(now, 2),
      },
      {
        ticketId: t7.id,
        authorId: admin.id,
        body: "Switching the bulk sprint rollover to a single Prisma transaction with `updateMany`. PR opening shortly — this will unblock PYT-8.",
        mentions: JSON.stringify([]),
        createdAt: subDays(now, 1),
      },
      {
        ticketId: t9.id,
        authorId: manager.id,
        body: "Red Blocked badge looks crisp on the Kanban board. Once the E2E test passes we can move this to Testing.",
        mentions: JSON.stringify([]),
        createdAt: subDays(now, 1),
      },
      {
        ticketId: t15.id,
        authorId: admin.id,
        body: "Confirmed HMAC SHA-256 verification against our staging GitHub webhook. Ready for final security check.",
        mentions: JSON.stringify([]),
        createdAt: subDays(now, 1),
      },
    ],
  });

  await prisma.githubLink.createMany({
    data: [
      {
        ticketId: t7.id,
        kind: GithubLinkKind.PR,
        externalId: "#148",
        title: "fix(sprint): batch ticket rollover inside Prisma transaction",
        url: "https://github.com/pycube/pyticket-core/pull/148",
        branch: "fix/pyt-7-pool-spike",
        author: "rohith",
        status: GithubLinkStatus.OPEN,
      },
      {
        ticketId: t7.id,
        kind: GithubLinkKind.COMMIT,
        externalId: "a8f29c1",
        title: "PYT-7 replace Promise.all updates with batched updateMany",
        url: "https://github.com/pycube/pyticket-core/commit/a8f29c1",
        branch: "fix/pyt-7-pool-spike",
        author: "rohith",
        status: GithubLinkStatus.COMMITTED,
      },
      {
        ticketId: t9.id,
        kind: GithubLinkKind.PR,
        externalId: "#142",
        title: "feat(board): red Blocked badge with blocker tooltip",
        url: "https://github.com/pycube/pyticket-core/pull/142",
        branch: "feat/pyt-9-blocked-badge",
        author: "rohith",
        status: GithubLinkStatus.OPEN,
      },
      {
        ticketId: t11.id,
        kind: GithubLinkKind.PR,
        externalId: "#139",
        title: "feat(comments): @mention autocomplete and notification hook",
        url: "https://github.com/pycube/pyticket-core/pull/139",
        branch: "feat/pyt-11-mentions",
        author: "rohith",
        status: GithubLinkStatus.MERGED,
      },
      {
        ticketId: t15.id,
        kind: GithubLinkKind.PR,
        externalId: "#146",
        title: "feat(github): webhook ingestion & ticket key auto-linking",
        url: "https://github.com/pycube/pyticket-core/pull/146",
        branch: "feat/pyt-15-gh-webhook",
        author: "rohith",
        status: GithubLinkStatus.OPEN,
      },
    ],
  });

  await prisma.activityLog.createMany({
    data: [
      { ticketId: t7.id, projectId: pytProject.id, actorId: qa.id, action: "TICKET_CREATED", field: "status", newValue: "To Do", createdAt: subDays(now, 4) },
      { ticketId: t7.id, projectId: pytProject.id, actorId: admin.id, action: "FIELD_UPDATED", field: "priority", oldValue: "HIGH", newValue: "CRITICAL", createdAt: subDays(now, 3) },
      { ticketId: t7.id, projectId: pytProject.id, actorId: dev2.id, action: "STATUS_CHANGED", field: "status", oldValue: "To Do", newValue: "In Progress", createdAt: subDays(now, 2) },
      { ticketId: t8.id, projectId: pytProject.id, actorId: qa.id, action: "LINK_ADDED", field: "link", newValue: "PYT-7 blocks PYT-8", createdAt: subDays(now, 2) },
      { ticketId: t9.id, projectId: pytProject.id, actorId: dev1.id, action: "STATUS_CHANGED", field: "status", oldValue: "In Progress", newValue: "In Review", createdAt: subDays(now, 1) },
      { ticketId: t10.id, projectId: pytProject.id, actorId: qa.id, action: "STATUS_CHANGED", field: "status", oldValue: "In Review", newValue: "Testing", createdAt: subDays(now, 1) },
      { ticketId: t11.id, projectId: pytProject.id, actorId: dev1.id, action: "STATUS_CHANGED", field: "status", oldValue: "Testing", newValue: "Done", createdAt: subDays(now, 2) },
    ],
  });

  await prisma.slackLog.createMany({
    data: [
      {
        projectId: pytProject.id,
        ticketId: t7.id,
        channel: "#pyticket-core",
        message: "🚨 Critical bug PYT-7 moved to In Progress — blocking PYT-8",
        status: "LOGGED",
        createdAt: subDays(now, 2),
      },
      {
        projectId: pytProject.id,
        ticketId: t9.id,
        channel: "#pyticket-core",
        message: "👀 PYT-9 (Add red 'Blocked' badge) moved to In Review · PR #142 opened",
        status: "LOGGED",
        createdAt: subDays(now, 1),
      },
      {
        projectId: pytProject.id,
        ticketId: t11.id,
        channel: "#pyticket-core",
        message: "✅ PYT-11 (@mention autocomplete) completed & PR #139 merged!",
        status: "LOGGED",
        createdAt: subDays(now, 2),
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: admin.id,
        actorId: manager.id,
        ticketId: t7.id,
        type: NotificationType.BLOCKED,
        title: "PYT-8 is blocked by PYT-7",
        message: "Critical bug PYT-7 is actively blocking Sprint 2 story PYT-8 (Sprint completion rollout).",
        isRead: false,
      },
      {
        userId: admin.id,
        actorId: manager.id,
        ticketId: t9.id,
        type: NotificationType.STATUS_CHANGED,
        title: "PYT-9 moved to In Review",
        message: "PYT-9 (Add red 'Blocked' badge) moved to In Review.",
        isRead: false,
      },
      {
        userId: admin.id,
        actorId: manager.id,
        ticketId: t10.id,
        type: NotificationType.COMMENTED,
        title: "New activity on PYT-10",
        message: "Started testing real-time burndown & velocity charts.",
        isRead: true,
      },
      {
        userId: manager.id,
        actorId: admin.id,
        ticketId: t7.id,
        type: NotificationType.ASSIGNED,
        title: "Assigned to critical bug PYT-7",
        message: "You were assigned to Fix PostgreSQL connection pool spike during bulk sprint move.",
        isRead: false,
      },
    ],
  });

  await prisma.emailOutbox.createMany({
    data: [
      {
        toEmail: "rohithtelidevara@gmail.com",
        subject: "[PyTicket] PYT-8 is blocked by PYT-7",
        body: "Critical bug PYT-7 is actively blocking Sprint 2 story PYT-8 (Sprint completion rollout).",
        ticketKey: "PYT-8",
        status: "QUEUED",
      },
      {
        toEmail: "rohith4750@gmail.com",
        subject: "[PyTicket] Assigned to critical bug PYT-7",
        body: "You were assigned to Fix PostgreSQL connection pool spike during bulk sprint move.",
        ticketKey: "PYT-7",
        status: "QUEUED",
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 14. Automation Rules & Intake Forms (Phase 4)
  // -------------------------------------------------------------------------
  await prisma.automationRule.createMany({
    data: [
      {
        projectId: pytProject.id,
        name: "Notify Manager when ticket hits Testing",
        description: "Automatically notifies the project manager whenever any ticket transitions to Testing.",
        enabled: true,
        triggerEvent: "STATUS_CHANGED",
        conditionField: "status",
        conditionValue: "Testing",
        actionType: "NOTIFY_USER",
        actionValue: manager.id,
        executionCount: 14,
        lastRunAt: subDays(now, 1),
      },
      {
        projectId: pytProject.id,
        name: "Post Slack alert on Critical tickets",
        description: "Sends a Slack notification to #pyticket-core whenever a Critical priority ticket is created.",
        enabled: true,
        triggerEvent: "TICKET_CREATED",
        conditionField: "priority",
        conditionValue: "CRITICAL",
        actionType: "POST_SLACK",
        actionValue: "New CRITICAL ticket created — immediate triage requested!",
        executionCount: 3,
        lastRunAt: subDays(now, 4),
      },
      {
        projectId: pytProject.id,
        name: "Auto-move parent story when all subtasks complete",
        description: "When the last subtask reaches Done, transition the parent story to In Review.",
        enabled: true,
        triggerEvent: "SUBTASK_COMPLETED",
        conditionField: null,
        conditionValue: null,
        actionType: "MOVE_PARENT_TO_STATUS",
        actionValue: "In Review",
        executionCount: 6,
        lastRunAt: subDays(now, 2),
      },
    ],
  });

  await prisma.intakeForm.create({
    data: {
      projectId: pytProject.id,
      slug: "pyticket-bug-report",
      title: "Report a Bug or Request a Feature",
      description: "Submit an issue straight to the PyTicket Core engineering backlog. Critical reports automatically alert #pyticket-core.",
      defaultType: TicketType.BUG,
      defaultPriority: TicketPriority.MEDIUM,
      fieldsJson: JSON.stringify([
        { name: "steps", label: "Steps to Reproduce", type: "textarea", required: false },
        { name: "environment", label: "Environment (Browser / OS)", type: "text", required: false },
      ]),
      enabled: true,
      submissionsCount: 9,
    },
  });

  console.log("✅ Seed complete!");
  console.log("   Accounts created:");
  console.log("   • Admin:   rohithtelidevara@gmail.com");
  console.log("   • Manager: rohith4750@gmail.com");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
