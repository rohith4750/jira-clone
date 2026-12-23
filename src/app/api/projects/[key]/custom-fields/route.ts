import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { denyUnlessProjectRole } from "@/backend/project-access";
import { createCustomFieldSchema, updateCustomFieldSchema } from "@/backend/validations";

type Context = { params: Promise<{ key: string }> };

/** The project, if the signed-in user may change its fields. */
async function manageProject(context: Context) {
  const auth = await requireApiAuth();
  if (auth.error) return { error: auth.error };

  const { key } = await context.params;
  const project = await prisma.project.findFirst({
    where: { OR: [{ key: key.toUpperCase() }, { id: key }] },
    include: { customFields: true },
  });
  if (!project) return { error: NextResponse.json({ error: "Project not found" }, { status: 404 }) };

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MANAGER");
  return denied ? { error: denied } : { project };
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export async function POST(req: NextRequest, context: Context) {
  const { project, error } = await manageProject(context);
  if (error) return error;

  const parsed = createCustomFieldSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid field" }, { status: 400 });
  }
  const { name, type, options } = parsed.data;
  if (project.customFields.some((f) => sameName(f.name, name))) {
    return NextResponse.json({ error: `This project already has a field called ${name}` }, { status: 409 });
  }
  if (project.customFields.length >= 30) {
    return NextResponse.json({ error: "A project can have up to 30 custom fields" }, { status: 400 });
  }

  const field = await prisma.customField.create({
    data: {
      projectId: project.id,
      name,
      type,
      options: type === "SELECT" ? options : [],
      order: project.customFields.reduce((max, f) => Math.max(max, f.order), -1) + 1,
    },
  });
  return NextResponse.json({ field }, { status: 201 });
}

/** Renames a field or changes its options. Its type is fixed, so saved values always stay valid. */
export async function PATCH(req: NextRequest, context: Context) {
  const { project, error } = await manageProject(context);
  if (error) return error;

  const parsed = updateCustomFieldSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid field" }, { status: 400 });
  }
  const { id, name, options } = parsed.data;
  const existing = project.customFields.find((f) => f.id === id);
  if (!existing) return NextResponse.json({ error: "Field not found" }, { status: 404 });
  if (name && project.customFields.some((f) => f.id !== id && sameName(f.name, name))) {
    return NextResponse.json({ error: `This project already has a field called ${name}` }, { status: 409 });
  }
  if (existing.type === "SELECT" && options?.length === 0) {
    return NextResponse.json({ error: "Add at least one option" }, { status: 400 });
  }

  const field = await prisma.customField.update({
    where: { id },
    data: { name, ...(existing.type === "SELECT" ? { options } : {}) },
  });
  return NextResponse.json({ field });
}

/** Also deletes the field's value on every ticket. */
export async function DELETE(req: NextRequest, context: Context) {
  const { project, error } = await manageProject(context);
  if (error) return error;

  const id = new URL(req.url).searchParams.get("id");
  if (!project.customFields.some((f) => f.id === id)) {
    return NextResponse.json({ error: "Field not found" }, { status: 404 });
  }
  await prisma.customField.delete({ where: { id: id! } });
  return NextResponse.json({ ok: true });
}
