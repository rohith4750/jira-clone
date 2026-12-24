import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { getProjectRoles, visibleProjects } from "@/backend/project-access";
import { createProjectSchema } from "@/backend/validations";
import { DEFAULT_WORKFLOW_PRESETS } from "@/shared/constants";
import { computeBlockedInfo } from "@/backend/ticket-events";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const compact = req.nextUrl.searchParams.get("compact") === "1";

  if (compact) {
    const projects = await prisma.project.findMany({
      where: visibleProjects(auth.session),
      include: {
        lead: { select: SAFE_USER_SELECT },
        statuses: { orderBy: { order: "asc" } },
      },
      orderBy: { createdAt: "asc" },
    });

    const roles = await getProjectRoles(auth.session, projects.map((p) => p.id));
    return NextResponse.json({
      projects: projects.map((p) => ({
        id: p.id,
        key: p.key,
        name: p.name,
        description: p.description,
        color: p.color,
        myRole: roles.get(p.id),
        leadId: p.leadId,
        lead: p.lead,
        ticketSeq: p.ticketSeq,
        githubRepo: p.githubRepo,
        createdAt: p.createdAt.toISOString(),
        statuses: p.statuses,
        stats: {
          totalTickets: 0,
          doneTickets: 0,
          inProgressTickets: 0,
          blockedTickets: 0,
          activeSprintName: null,
          progressPct: 0,
        },
      })),
    });
  }

  const projects = await prisma.project.findMany({
    where: visibleProjects(auth.session),
    include: {
      lead: { select: SAFE_USER_SELECT },
      statuses: { orderBy: { order: "asc" } },
      sprints: { where: { status: "ACTIVE" }, take: 1 },
      tickets: {
        where: { type: { not: "SUBTASK" } },
        select: {
          id: true,
          status: { select: { category: true, name: true, color: true } },
          incomingLinks: {
            where: { type: "BLOCKS" },
            include: {
              sourceTicket: {
                select: {
                  id: true,
                  key: true,
                  title: true,
                  status: { select: { name: true, category: true, color: true } },
                },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const roles = await getProjectRoles(auth.session, projects.map((p) => p.id));
  const summaries = projects.map((p) => {
    const totalTickets = p.tickets.length;
    const doneTickets = p.tickets.filter((t) => t.status.category === "DONE").length;
    const inProgressTickets = p.tickets.filter((t) => t.status.category === "IN_PROGRESS").length;
    const blockedTickets = p.tickets.filter((t) => computeBlockedInfo(t).isBlocked).length;
    const progressPct = totalTickets > 0 ? Math.round((doneTickets / totalTickets) * 100) : 0;

    return {
      id: p.id,
      key: p.key,
      name: p.name,
      description: p.description,
      color: p.color,
      myRole: roles.get(p.id),
      leadId: p.leadId,
      lead: p.lead,
      ticketSeq: p.ticketSeq,
      githubRepo: p.githubRepo,
      createdAt: p.createdAt.toISOString(),
      statuses: p.statuses,
      stats: {
        totalTickets,
        doneTickets,
        inProgressTickets,
        blockedTickets,
        activeSprintName: p.sprints[0]?.name ?? null,
        progressPct,
      },
    };
  });

  return NextResponse.json({ projects: summaries });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createProjectSchema.safeParse({
    ...body,
    key: typeof body?.key === "string" ? body.key.toUpperCase().trim() : "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const existing = await prisma.project.findUnique({ where: { key: parsed.data.key } });
  if (existing) {
    return NextResponse.json({ error: `Project key "${parsed.data.key}" is already in use` }, { status: 409 });
  }

  const preset = DEFAULT_WORKFLOW_PRESETS[parsed.data.preset];
  const leadId = parsed.data.leadId || auth.session.userId;
  // Only these people can open it at first. Others are given access in its settings.
  const memberIds = Array.from(new Set([auth.session.userId, leadId]));

  const project = await prisma.project.create({
    data: {
      name: parsed.data.name.trim(),
      key: parsed.data.key,
      description: parsed.data.description,
      color: parsed.data.color,
      leadId,
      statuses: {
        create: preset.statuses.map((s) => ({
          name: s.name,
          key: s.key,
          category: s.category,
          color: s.color,
          order: s.order,
          wipLimit: s.wipLimit,
          isDefault: s.isDefault,
        })),
      },
      members: {
        create: memberIds.map((userId) => ({ userId })),
      },
      labels: {
        create: [
          { name: "backend", color: "#2563eb" },
          { name: "frontend", color: "#7c3aed" },
          { name: "bug-triage", color: "#dc2626" },
          { name: "ux-polish", color: "#ec4899" },
        ],
      },
      intakeForms: {
        create: {
          slug: `${parsed.data.key.toLowerCase()}-intake`,
          title: `${parsed.data.name} Issue Intake`,
          description: `Submit a bug or request directly into the ${parsed.data.name} backlog.`,
          defaultType: "BUG",
          defaultPriority: "MEDIUM",
          fieldsJson: JSON.stringify([
            { name: "environment", label: "Environment", type: "text", required: false },
          ]),
        },
      },
    },
    include: {
      lead: { select: SAFE_USER_SELECT },
      statuses: { orderBy: { order: "asc" } },
    },
  });

  return NextResponse.json({ project }, { status: 201 });
}
