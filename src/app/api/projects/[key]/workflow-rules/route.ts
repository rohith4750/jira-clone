import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { createWorkflowRuleSchema } from "@/backend/validations";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  if (denied) return denied;

  const body = await req.json();
  const parsed = createWorkflowRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid rule" }, { status: 400 });
  }

  const statusIds = Array.from(new Set([parsed.data.toStatusId, parsed.data.fromStatusId].filter((id): id is string => Boolean(id))));
  const known = await prisma.workflowStatus.count({ where: { projectId: project.id, id: { in: statusIds } } });
  if (known !== statusIds.length) return NextResponse.json({ error: "Status not found in this project" }, { status: 400 });

  const rule = await prisma.workflowRule.create({
    data: {
      projectId: project.id,
      fromStatusId: parsed.data.fromStatusId || null,
      toStatusId: parsed.data.toStatusId,
      requiredRole: parsed.data.requiredRole || null,
      requireAssignee: parsed.data.requireAssignee,
      requireComment: parsed.data.requireComment,
      description: parsed.data.description,
    },
    include: { fromStatus: true, toStatus: true },
  });

  return NextResponse.json({ rule }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Rule id required" }, { status: 400 });

  const existing = await prisma.workflowRule.findUnique({ where: { id }, select: { projectId: true } });
  if (!existing) return NextResponse.json({ error: "Rule not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MANAGER");
  if (denied) return denied;

  await prisma.workflowRule.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
