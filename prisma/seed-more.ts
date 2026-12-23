import {
  PrismaClient,
  StatusCategory,
  TicketPriority,
  TicketType,
  UserRole,
  SprintStatus,
  ReleaseStatus,
  TicketLinkType,
  GithubLinkKind,
  GithubLinkStatus,
  NotificationType,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { subDays, addDays } from "date-fns";
import { getSeedPassword } from "./seed-password";

const prisma = new PrismaClient();

async function assignMultiple(ticketId: string, userIds: string[]) {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  for (const uid of unique) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "TicketAssignee" ("ticketId", "userId", "assignedAt") VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
      ticketId,
      uid
    );
  }
}

async function main() {
  console.log("🚀 Enriching PyTicket (jira-clone) with realistic data...");
  const now = new Date();
  const pwHash = await bcrypt.hash(getSeedPassword(), 10);

  // Preserve existing real Admin & Manager accounts
  const admin =
    (await prisma.user.findUnique({ where: { email: "rohithtelidevara@gmail.com" } })) ??
    (await prisma.user.findFirst({ where: { role: UserRole.ADMIN } }));
  const manager =
    (await prisma.user.findUnique({ where: { email: "rohith4750@gmail.com" } })) ??
    (await prisma.user.findFirst({ where: { role: UserRole.MANAGER } })) ??
    admin;

  if (!admin || !manager) {
    throw new Error("Run npm run db:seed first so the Admin/Manager accounts exist.");
  }

  // Upsert realistic supporting teammates for rich multi-assignee & workload charts
  const teammateDefs = [
    { name: "Arjun Menon", email: "arjun.menon@example.com", role: UserRole.MEMBER, title: "Senior Full-Stack Engineer", department: "Engineering", avatarColor: "#1a6fbe" },
    { name: "Priya Krishnan", email: "priya.k@example.com", role: UserRole.MEMBER, title: "QA Automation Lead", department: "Quality", avatarColor: "#0e9cb0" },
    { name: "Sandeep Varma", email: "sandeep.v@example.com", role: UserRole.MEMBER, title: "Backend & Data Engineer", department: "Platform", avatarColor: "#1f9d6b" },
    { name: "Neha Desai", email: "neha.d@example.com", role: UserRole.MEMBER, title: "UI/UX & Frontend Engineer", department: "Design Systems", avatarColor: "#7c3aed" },
    { name: "Daniel Hayes", email: "daniel.h@example.com", role: UserRole.VIEWER, title: "Operations Stakeholder", department: "Operations", avatarColor: "#e0a106" },
  ];

  const teammates = [];
  for (const def of teammateDefs) {
    const u = await prisma.user.upsert({
      where: { email: def.email },
      create: { ...def, passwordHash: pwHash },
      update: { isActive: true },
    });
    teammates.push(u);
  }
  const [arjun, priya, sandeep, neha, daniel] = teammates;
  const allUsers = [admin, manager, ...teammates];

  // Ensure all users are members of existing projects
  const existingProjects = await prisma.project.findMany();
  for (const p of existingProjects) {
    for (const u of allUsers) {
      await prisma.projectMember.upsert({
        where: { projectId_userId: { projectId: p.id, userId: u.id } },
        create: { projectId: p.id, userId: u.id, role: u.role },
        update: {},
      });
    }
  }

  // Enrich existing PYT tickets with multiple assignees
  const pytExisting = await prisma.project.findUnique({ where: { key: "PYT" } });
  if (pytExisting) {
    const pytTickets = await prisma.ticket.findMany({ where: { projectId: pytExisting.id } });
    for (let i = 0; i < pytTickets.length; i++) {
      const t = pytTickets[i];
      const pool = [
        admin.id,
        manager.id,
        arjun.id,
        priya.id,
        sandeep.id,
        neha.id,
      ];
      const pick = [pool[i % pool.length], pool[(i + 2) % pool.length]];
      if (i % 3 === 0) pick.push(pool[(i + 4) % pool.length]);
      await assignMultiple(t.id, pick);
    }
  }

  // Create helper to build a rich project idempotently
  async function ensureProject(cfg: {
    key: string;
    name: string;
    description: string;
    color: string;
    leadId: string;
    githubRepo: string;
    slackChannel: string;
    statuses: Array<{ name: string; key: string; category: StatusCategory; color: string; order: number; wipLimit?: number | null; isDefault?: boolean }>;
  }) {
    const existing = await prisma.project.findUnique({
      where: { key: cfg.key },
      include: { statuses: { orderBy: { order: "asc" } } },
    });
    if (existing) {
      return { project: existing, alreadyExisted: true };
    }

    const project = await prisma.project.create({
      data: {
        key: cfg.key,
        name: cfg.name,
        description: cfg.description,
        color: cfg.color,
        leadId: cfg.leadId,
        githubRepo: cfg.githubRepo,
        slackChannel: cfg.slackChannel,
        slackEnabled: true,
        slackEvents: JSON.stringify(["TICKET_CREATED", "STATUS_CHANGED", "BLOCKED", "RELEASED"]),
        statuses: { create: cfg.statuses },
        members: { create: allUsers.map((u) => ({ userId: u.id, role: u.role })) },
        labels: {
          create: [
            { name: "backend", color: "#1a6fbe" },
            { name: "frontend", color: "#0e9cb0" },
            { name: "infra", color: "#1f9d6b" },
            { name: "critical-path", color: "#d64545" },
            { name: "security", color: "#b83434" },
            { name: "ux", color: "#7c3aed" },
          ],
        },
      },
      include: { statuses: { orderBy: { order: "asc" } } },
    });
    return { project, alreadyExisted: false };
  }

  // -------------------------------------------------------------------------
  // Project 1: RFID — RFID Telemetry Engine
  // -------------------------------------------------------------------------
  const { project: rfid, alreadyExisted: rfidExists } = await ensureProject({
    key: "RFID",
    name: "RFID Telemetry Engine",
    description: "Real-time MQTT → Kafka ingestion pipeline, reader calibration, and exception alerting for warehouse & lab tracking.",
    color: "#0e9cb0",
    leadId: admin.id,
    githubRepo: "pycube/rfid-telemetry",
    slackChannel: "#rfid-ops",
    statuses: [
      { name: "To Do", key: "todo", category: StatusCategory.TODO, color: "#66758c", order: 0, isDefault: true },
      { name: "In Progress", key: "in_progress", category: StatusCategory.IN_PROGRESS, color: "#1a6fbe", order: 1, wipLimit: 5 },
      { name: "In Review", key: "in_review", category: StatusCategory.IN_PROGRESS, color: "#7c3aed", order: 2, wipLimit: 4 },
      { name: "Testing", key: "testing", category: StatusCategory.IN_PROGRESS, color: "#e0a106", order: 3, wipLimit: 4 },
      { name: "Done", key: "done", category: StatusCategory.DONE, color: "#1f9d6b", order: 4 },
    ],
  });

  if (!rfidExists) {
    const [rTodo, rProg, rRev, rTest, rDone] = rfid.statuses;
    const relR1 = await prisma.release.create({
      data: {
        projectId: rfid.id,
        name: "v4.0.0",
        description: "Multi-port reader heartbeat & Kafka consumer rebalance fix.",
        status: ReleaseStatus.RELEASED,
        releaseDate: subDays(now, 10),
        releasedAt: subDays(now, 10),
      },
    });
    const relR2 = await prisma.release.create({
      data: {
        projectId: rfid.id,
        name: "v4.1.0",
        description: "Live SSE telemetry dashboard, SLA breach alerts & dead-letter replay.",
        status: ReleaseStatus.UNRELEASED,
        releaseDate: addDays(now, 12),
      },
    });

    const spR1 = await prisma.sprint.create({
      data: {
        projectId: rfid.id,
        name: "Sprint 21 — Ingestion",
        goal: "Stabilize MQTT bridge reconnects and dedup burst reads.",
        status: SprintStatus.COMPLETED,
        order: 1,
        startDate: subDays(now, 24),
        endDate: subDays(now, 10),
        completedAt: subDays(now, 10),
      },
    });
    const spR2 = await prisma.sprint.create({
      data: {
        projectId: rfid.id,
        name: "Sprint 22 — Live SLA Alerts",
        goal: "Ship real-time SSE streams, SLA sweeps, and exception auto-resolution.",
        status: SprintStatus.ACTIVE,
        order: 2,
        startDate: subDays(now, 6),
        endDate: addDays(now, 8),
      },
    });
    const spR3 = await prisma.sprint.create({
      data: {
        projectId: rfid.id,
        name: "Sprint 23 — Multi-Region",
        goal: "Active-active reader failover & latency tuning.",
        status: SprintStatus.PLANNED,
        order: 3,
        startDate: addDays(now, 9),
        endDate: addDays(now, 23),
      },
    });

    // Burndown snapshots for Sprint 22
    const snaps = [
      { d: -6, total: 38, done: 0, rem: 38 },
      { d: -5, total: 38, done: 5, rem: 33 },
      { d: -4, total: 41, done: 8, rem: 33 },
      { d: -3, total: 41, done: 13, rem: 28 },
      { d: -2, total: 41, done: 18, rem: 23 },
      { d: -1, total: 41, done: 21, rem: 20 },
      { d: 0, total: 41, done: 24, rem: 17 },
    ];
    for (const s of snaps) {
      const dt = subDays(now, -s.d);
      dt.setHours(0, 0, 0, 0);
      await prisma.sprintSnapshot.create({
        data: { sprintId: spR2.id, date: dt, totalPoints: s.total, completedPoints: s.done, remainingPoints: s.rem },
      });
    }

    const epicR1 = await prisma.ticket.create({
      data: {
        number: 1, key: "RFID-1", projectId: rfid.id,
        title: "Real-Time Telemetry Streaming & SLA Engine",
        description: "End-to-end observation pipeline from edge readers to live browser dashboards with 60s SLA exception sweeps.",
        type: TicketType.EPIC, priority: TicketPriority.CRITICAL,
        statusId: rProg.id, releaseId: relR2.id, assigneeId: admin.id, reporterId: manager.id, storyPoints: 21, rank: 1,
      },
    });
    await assignMultiple(epicR1.id, [admin.id, sandeep.id]);

    const rfidItems = [
      { n: 2, t: "Deduplicate burst EPC tag reads within 500ms sliding window", type: TicketType.STORY, p: TicketPriority.HIGH, st: rDone, sp: spR1, rel: relR1, pts: 8, users: [sandeep.id, arjun.id] },
      { n: 3, t: "Fix MQTT reconnect exponential backoff jitter", type: TicketType.BUG, p: TicketPriority.CRITICAL, st: rDone, sp: spR1, rel: relR1, pts: 5, users: [sandeep.id] },
      { n: 4, t: "Add Kafka dead-letter queue replay CLI tool", type: TicketType.TASK, p: TicketPriority.MEDIUM, st: rDone, sp: spR1, rel: relR1, pts: 5, users: [admin.id, sandeep.id] },
      { n: 5, t: "SSE stream reconnection with Last-Event-ID cursor", type: TicketType.STORY, p: TicketPriority.HIGH, st: rDone, sp: spR2, rel: relR2, pts: 8, users: [arjun.id, neha.id] },
      { n: 6, t: "Memory leak in Kafka batch consumer during 10k msg/s spike", type: TicketType.BUG, p: TicketPriority.CRITICAL, st: rProg, sp: spR2, rel: relR2, pts: 8, users: [sandeep.id, admin.id] },
      { n: 7, t: "SLA breach banner & audio alert toggle on live wallboard", type: TicketType.STORY, p: TicketPriority.HIGH, st: rTodo, sp: spR2, rel: relR2, pts: 5, users: [neha.id, arjun.id] },
      { n: 8, t: "Reader firmware heartbeat timeout threshold config", type: TicketType.TASK, p: TicketPriority.MEDIUM, st: rRev, sp: spR2, rel: relR2, pts: 3, users: [sandeep.id, priya.id] },
      { n: 9, t: "Load test 50 concurrent checkpoints pushing telemetry", type: TicketType.TASK, p: TicketPriority.HIGH, st: rTest, sp: spR2, rel: relR2, pts: 5, users: [priya.id, sandeep.id] },
      { n: 10, t: "Dark mode contrast polish for live route status pills", type: TicketType.BUG, p: TicketPriority.LOW, st: rDone, sp: spR2, rel: relR2, pts: 2, users: [neha.id] },
      { n: 11, t: "Auto-resolve stale container mismatch exceptions on delivery", type: TicketType.STORY, p: TicketPriority.HIGH, st: rRev, sp: spR2, rel: relR2, pts: 5, users: [admin.id, priya.id] },
      { n: 12, t: "Regional Kafka mirror failover runbook & alerts", type: TicketType.STORY, p: TicketPriority.MEDIUM, st: rTodo, sp: spR3, rel: relR2, pts: 8, users: [sandeep.id] },
      { n: 13, t: "Export reader uptime metrics as Prometheus endpoint", type: TicketType.TASK, p: TicketPriority.LOW, st: rTodo, sp: spR3, rel: null, pts: 3, users: [arjun.id] },
      { n: 14, t: "Duplicate alert: wallboard reconnect spinner stays visible", type: TicketType.BUG, p: TicketPriority.MEDIUM, st: rTodo, sp: null, rel: null, pts: 2, users: [priya.id, neha.id] },
    ];

    const createdRfid: Record<number, string> = {};
    for (const it of rfidItems) {
      const tk = await prisma.ticket.create({
        data: {
          number: it.n,
          key: `RFID-${it.n}`,
          projectId: rfid.id,
          title: it.t,
          description: `Implementation details, acceptance criteria, and telemetry verification steps for ${it.t}.`,
          type: it.type,
          priority: it.p,
          statusId: it.st.id,
          sprintId: it.sp?.id ?? null,
          epicId: epicR1.id,
          releaseId: it.rel?.id ?? null,
          assigneeId: it.users[0],
          reporterId: manager.id,
          storyPoints: it.pts,
          rank: it.n,
          dueDate: it.st.category === StatusCategory.DONE ? null : addDays(now, (it.n % 7) + 1),
          resolvedAt: it.st.category === StatusCategory.DONE ? subDays(now, it.n % 5) : null,
        },
      });
      createdRfid[it.n] = tk.id;
      await assignMultiple(tk.id, it.users);
    }

    await prisma.project.update({ where: { id: rfid.id }, data: { ticketSeq: 14 } });

    // Real blocking & duplicate links
    await prisma.ticketLink.createMany({
      data: [
        { sourceTicketId: createdRfid[6], targetTicketId: createdRfid[7], type: TicketLinkType.BLOCKS, createdById: admin.id },
        { sourceTicketId: createdRfid[8], targetTicketId: createdRfid[12], type: TicketLinkType.BLOCKS, createdById: manager.id },
        { sourceTicketId: createdRfid[14], targetTicketId: createdRfid[5], type: TicketLinkType.DUPLICATES, createdById: priya.id },
      ],
    });

    await prisma.comment.createMany({
      data: [
        { ticketId: createdRfid[6], authorId: priya.id, body: "Saw RSS climb from 420 MB to 2.8 GB after 45 min at 10k msg/s. @sandeep @rohith heap snapshot attached in Drive.", mentions: JSON.stringify(["sandeep", "rohith"]), createdAt: subDays(now, 2) },
        { ticketId: createdRfid[6], authorId: sandeep.id, body: "Found it — unclosed event listener inside retry wrapper. Pushing PR now; this will unblock RFID-7.", mentions: JSON.stringify([]), createdAt: subDays(now, 1) },
        { ticketId: createdRfid[9], authorId: arjun.id, body: "All 50 simulated checkpoints stayed under 120ms p95 latency during burst!", mentions: JSON.stringify([]), createdAt: subDays(now, 1) },
      ],
    });

    await prisma.githubLink.createMany({
      data: [
        { ticketId: createdRfid[6], kind: GithubLinkKind.PR, externalId: "#284", title: "fix(kafka): detach retry listener to stop memory leak", url: "https://github.com/pycube/rfid-telemetry/pull/284", branch: "fix/rfid-6-memleak", author: "sandeep-py", status: GithubLinkStatus.OPEN },
        { ticketId: createdRfid[5], kind: GithubLinkKind.PR, externalId: "#271", title: "feat(sse): Last-Event-ID replay buffer", url: "https://github.com/pycube/rfid-telemetry/pull/271", branch: "feat/rfid-5-sse", author: "arjun-py", status: GithubLinkStatus.MERGED },
      ],
    });

    await prisma.slackLog.createMany({
      data: [
        { projectId: rfid.id, ticketId: createdRfid[6], channel: "#rfid-ops", message: "🚨 Critical bug RFID-6 blocking RFID-7 — memory leak identified in Kafka consumer", status: "LOGGED", createdAt: subDays(now, 1) },
        { projectId: rfid.id, ticketId: createdRfid[9], channel: "#rfid-ops", message: "🧪 RFID-9 moved to Testing — 50-checkpoint load test running", status: "LOGGED", createdAt: subDays(now, 1) },
      ],
    });

    await prisma.intakeForm.create({
      data: {
        projectId: rfid.id,
        slug: "rfid-reader-incident",
        title: "Report RFID Reader or Checkpoint Incident",
        description: "Flag offline readers, antenna faults, or missed scans straight to the telemetry engineering queue.",
        defaultType: TicketType.BUG,
        defaultPriority: TicketPriority.HIGH,
        fieldsJson: JSON.stringify([
          { name: "readerId", label: "Reader / Checkpoint ID", type: "text", required: true },
          { name: "impact", label: "Operational Impact", type: "textarea", required: false },
        ]),
        submissionsCount: 14,
      },
    });
  }

  // -------------------------------------------------------------------------
  // Project 2: API — Pycube Platform API
  // -------------------------------------------------------------------------
  const { project: api, alreadyExisted: apiExists } = await ensureProject({
    key: "API",
    name: "Pycube Platform API",
    description: "Unified REST & GraphQL API gateway, OAuth2/JWT auth, tenant isolation, and rate limiting.",
    color: "#1a6fbe",
    leadId: manager.id,
    githubRepo: "pycube/platform-api",
    slackChannel: "#platform-api",
    statuses: [
      { name: "Backlog", key: "backlog", category: StatusCategory.TODO, color: "#66758c", order: 0, isDefault: true },
      { name: "Active", key: "active", category: StatusCategory.IN_PROGRESS, color: "#1a6fbe", order: 1, wipLimit: 5 },
      { name: "Review", key: "review", category: StatusCategory.IN_PROGRESS, color: "#7c3aed", order: 2, wipLimit: 3 },
      { name: "Shipped", key: "shipped", category: StatusCategory.DONE, color: "#1f9d6b", order: 3 },
    ],
  });

  if (!apiExists) {
    const [aBack, aAct, aRev, aDone] = api.statuses;
    const spA1 = await prisma.sprint.create({
      data: { projectId: api.id, name: "API Sprint 8", goal: "JWT rotation & rate-limit Redis cluster.", status: SprintStatus.COMPLETED, order: 1, startDate: subDays(now, 21), endDate: subDays(now, 7), completedAt: subDays(now, 7) },
    });
    const spA2 = await prisma.sprint.create({
      data: { projectId: api.id, name: "API Sprint 9", goal: "Ship webhook signing v2 & OpenAPI 3.1 docs.", status: SprintStatus.ACTIVE, order: 2, startDate: subDays(now, 4), endDate: addDays(now, 10) },
    });

    const apiItems = [
      { n: 1, t: "Rotate RS256 signing keys with zero-downtime JWKS", type: TicketType.STORY, p: TicketPriority.CRITICAL, st: aDone, sp: spA1, pts: 8, users: [admin.id, sandeep.id] },
      { n: 2, t: "Per-tenant sliding window rate limiter", type: TicketType.STORY, p: TicketPriority.HIGH, st: aDone, sp: spA1, pts: 5, users: [sandeep.id, arjun.id] },
      { n: 3, t: "HMAC-SHA256 webhook signature v2 header spec", type: TicketType.STORY, p: TicketPriority.HIGH, st: aAct, sp: spA2, pts: 5, users: [arjun.id, admin.id] },
      { n: 4, t: "Auto-generate OpenAPI 3.1 docs from Zod schemas", type: TicketType.TASK, p: TicketPriority.MEDIUM, st: aRev, sp: spA2, pts: 5, users: [neha.id, arjun.id] },
      { n: 5, t: "Fix 500 error when pagination cursor contains + character", type: TicketType.BUG, p: TicketPriority.HIGH, st: aAct, sp: spA2, pts: 3, users: [sandeep.id, priya.id] },
      { n: 6, t: "Audit logging middleware for admin mutating endpoints", type: TicketType.TASK, p: TicketPriority.MEDIUM, st: aDone, sp: spA2, pts: 3, users: [admin.id, priya.id] },
      { n: 7, t: "Add GraphQL depth & complexity limiter", type: TicketType.STORY, p: TicketPriority.LOW, st: aBack, sp: spA2, pts: 5, users: [arjun.id] },
      { n: 8, t: "SDK TypeScript client codegen workflow", type: TicketType.TASK, p: TicketPriority.MEDIUM, st: aBack, sp: null, pts: 5, users: [neha.id, arjun.id] },
    ];
    for (const it of apiItems) {
      const tk = await prisma.ticket.create({
        data: {
          number: it.n, key: `API-${it.n}`, projectId: api.id, title: it.t,
          description: `API contract specification and test coverage checklist for: ${it.t}.`,
          type: it.type, priority: it.p, statusId: it.st.id, sprintId: it.sp?.id ?? null,
          assigneeId: it.users[0], reporterId: manager.id, storyPoints: it.pts, rank: it.n,
          resolvedAt: it.st.category === StatusCategory.DONE ? subDays(now, it.n % 4) : null,
        },
      });
      await assignMultiple(tk.id, it.users);
    }
    await prisma.project.update({ where: { id: api.id }, data: { ticketSeq: 8 } });
  }

  // -------------------------------------------------------------------------
  // Project 3: OPS — DevOps & Cloud Infrastructure
  // -------------------------------------------------------------------------
  const { project: ops, alreadyExisted: opsExists } = await ensureProject({
    key: "OPS",
    name: "DevOps & Cloud Infra",
    description: "Kubernetes manifests, CI/CD pipelines, PostgreSQL HA backups, observability dashboards, and security patching.",
    color: "#1f9d6b",
    leadId: admin.id,
    githubRepo: "pycube/cloud-infra",
    slackChannel: "#infra-alerts",
    statuses: [
      { name: "To Do", key: "todo", category: StatusCategory.TODO, color: "#66758c", order: 0, isDefault: true },
      { name: "In Progress", key: "in_progress", category: StatusCategory.IN_PROGRESS, color: "#1a6fbe", order: 1, wipLimit: 4 },
      { name: "In Review", key: "in_review", category: StatusCategory.IN_PROGRESS, color: "#7c3aed", order: 2, wipLimit: 3 },
      { name: "Testing", key: "testing", category: StatusCategory.IN_PROGRESS, color: "#e0a106", order: 3, wipLimit: 3 },
      { name: "Done", key: "done", category: StatusCategory.DONE, color: "#1f9d6b", order: 4 },
    ],
  });

  if (!opsExists) {
    const [oTodo, oProg, oRev, oTest, oDone] = ops.statuses;
    const spO1 = await prisma.sprint.create({
      data: { projectId: ops.id, name: "Infra Sprint 12", goal: "Automate encrypted PG snapshots & Grafana SLO alerts.", status: SprintStatus.ACTIVE, order: 1, startDate: subDays(now, 3), endDate: addDays(now, 11) },
    });

    const opsItems = [
      { n: 1, t: "Automated nightly PostgreSQL WAL archive & restore drill", type: TicketType.STORY, p: TicketPriority.CRITICAL, st: oProg, pts: 8, users: [admin.id, sandeep.id] },
      { n: 2, t: "Upgrade Next.js production Docker image to Node 22 Alpine", type: TicketType.TASK, p: TicketPriority.MEDIUM, st: oRev, pts: 3, users: [sandeep.id] },
      { n: 3, t: "Configure Grafana latency SLO alert to #infra-alerts", type: TicketType.TASK, p: TicketPriority.HIGH, st: oTest, pts: 3, users: [priya.id, admin.id] },
      { n: 4, t: "Patch TLS 1.3 cipher suite across ingress load balancers", type: TicketType.BUG, p: TicketPriority.HIGH, st: oDone, pts: 2, users: [admin.id] },
      { n: 5, t: "Add blue/green deployment rollback check in GitHub Actions", type: TicketType.STORY, p: TicketPriority.HIGH, st: oTodo, pts: 5, users: [arjun.id, sandeep.id] },
      { n: 6, t: "Provision read-only analytics replica for Reports screen", type: TicketType.STORY, p: TicketPriority.MEDIUM, st: oTodo, pts: 5, users: [sandeep.id, manager.id] },
    ];
    for (const it of opsItems) {
      const tk = await prisma.ticket.create({
        data: {
          number: it.n, key: `OPS-${it.n}`, projectId: ops.id, title: it.t,
          description: `Infrastructure rollout checklist and rollback plan for: ${it.t}.`,
          type: it.type, priority: it.p, statusId: it.st.id, sprintId: spO1.id,
          assigneeId: it.users[0], reporterId: admin.id, storyPoints: it.pts, rank: it.n,
          dueDate: it.st.category === StatusCategory.DONE ? null : addDays(now, (it.n % 6) + 2),
          resolvedAt: it.st.category === StatusCategory.DONE ? subDays(now, 1) : null,
        },
      });
      await assignMultiple(tk.id, it.users);
    }
    await prisma.project.update({ where: { id: ops.id }, data: { ticketSeq: 6 } });
  }

  // Add rich unread notifications for Admin & Manager so Inbox feels alive
  await prisma.notification.createMany({
    data: [
      {
        userId: admin.id,
        actorId: priya.id,
        type: NotificationType.MENTIONED,
        title: "Priya Krishnan mentioned you in RFID-6",
        message: "Saw RSS climb from 420 MB to 2.8 GB after 45 min at 10k msg/s. @sandeep @rohith",
        isRead: false,
      },
      {
        userId: admin.id,
        actorId: sandeep.id,
        type: NotificationType.BLOCKED,
        title: "RFID-7 is blocked by RFID-6",
        message: "Memory leak in Kafka consumer is blocking the SLA breach banner rollout.",
        isRead: false,
      },
      {
        userId: manager.id,
        actorId: arjun.id,
        type: NotificationType.STATUS_CHANGED,
        title: "API-4 moved to Review",
        message: "Arjun Menon & Neha Desai completed OpenAPI 3.1 Zod generation.",
        isRead: false,
      },
    ],
  });

  // Extra summary counts
  const [userCount, projCount, ticketCount, sprintCount] = await Promise.all([
    prisma.user.count(),
    prisma.project.count(),
    prisma.ticket.count(),
    prisma.sprint.count(),
  ]);

  console.log("✅ Enriched database successfully!");
  console.log(`   • Users:    ${userCount}`);
  console.log(`   • Projects: ${projCount}`);
  console.log(`   • Sprints:  ${sprintCount}`);
  console.log(`   • Tickets:  ${ticketCount}`);
  console.log("   (All existing accounts and custom projects like MHH preserved!)");
}

main()
  .catch((e) => {
    console.error("Seed-more error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
