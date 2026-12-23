import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { createFormSchema } from "@/backend/validations";
import { slugify } from "@/shared/utils";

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
  const parsed = createFormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid form" }, { status: 400 });
  }

  const slug = `${project.key.toLowerCase()}-${slugify(parsed.data.title)}-${Date.now().toString().slice(-4)}`;

  const form = await prisma.intakeForm.create({
    data: {
      projectId: project.id,
      slug,
      title: parsed.data.title,
      description: parsed.data.description,
      defaultType: parsed.data.defaultType,
      defaultPriority: parsed.data.defaultPriority,
      fieldsJson: parsed.data.fieldsJson || "[]",
      enabled: parsed.data.enabled,
    },
  });

  return NextResponse.json({ form }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const existing = await prisma.intakeForm.findUnique({ where: { id }, select: { projectId: true } });
  if (!existing) return NextResponse.json({ error: "Form not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MANAGER");
  if (denied) return denied;

  await prisma.intakeForm.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
