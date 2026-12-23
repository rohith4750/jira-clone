import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createAutomationSchema } from "@/lib/validations";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
  });
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const body = await req.json();
  const parsed = createAutomationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid automation rule" }, { status: 400 });
  }

  const rule = await prisma.automationRule.create({
    data: {
      projectId: project.id,
      ...parsed.data,
    },
  });

  return NextResponse.json({ rule }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const body = await req.json();
  if (!body?.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const rule = await prisma.automationRule.update({
    where: { id: body.id },
    data: {
      ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
      ...(body.name ? { name: String(body.name) } : {}),
    },
  });

  return NextResponse.json({ rule });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth("MANAGER");
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await prisma.automationRule.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
