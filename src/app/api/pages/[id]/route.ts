import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { readPageContent } from "@/backend/page-content";
import { denyUnlessProjectAccess, denyUnlessProjectRole } from "@/backend/project-access";
import { movePageSchema, updatePageSchema } from "@/backend/validations";

type Context = { params: Promise<{ id: string }> };

const NOT_FOUND = { error: "Page not found" };

export async function GET(_req: NextRequest, context: Context) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const page = await prisma.page.findUnique({
    where: { id: (await context.params).id },
    select: {
      id: true,
      projectId: true,
      parentId: true,
      title: true,
      content: true,
      version: true,
      createdAt: true,
      editedAt: true,
      createdBy: { select: { name: true } },
      updatedBy: { select: { name: true } },
    },
  });
  if (!page) return NextResponse.json(NOT_FOUND, { status: 404 });

  const denied = await denyUnlessProjectAccess(auth.session, page.projectId);
  if (denied) return denied;

  return NextResponse.json({ page });
}

/** Saves the title and content, unless someone else saved the page after `version`. */
export async function PATCH(req: NextRequest, context: Context) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.page.findUnique({ where: { id }, select: { projectId: true } });
  if (!existing) return NextResponse.json(NOT_FOUND, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, existing.projectId, "MEMBER");
  if (denied) return denied;

  const parsed = updatePageSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid page" }, { status: 400 });
  }
  const { version, title, content } = parsed.data;

  const editedAt = new Date();
  const data: Prisma.PageUncheckedUpdateManyInput = {
    version: { increment: 1 },
    updatedById: auth.session.userId,
    editedAt,
  };
  if (title !== undefined) data.title = title;
  if (content !== undefined) {
    const doc = readPageContent(content);
    if (!doc.content) return NextResponse.json({ error: doc.error }, { status: 400 });
    data.content = doc.content as Prisma.InputJsonValue;
    data.text = doc.text;
  }

  const { count } = await prisma.page.updateMany({ where: { id, version }, data });
  if (count === 0) {
    return NextResponse.json({ error: "Someone else changed this page." }, { status: 409 });
  }
  return NextResponse.json({
    page: { version: version + 1, editedAt, updatedBy: { name: auth.session.name } },
  });
}

/** Moves the page, and everything under it, to another parent. */
export async function PUT(req: NextRequest, context: Context) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const page = await prisma.page.findUnique({ where: { id }, select: { projectId: true } });
  if (!page) return NextResponse.json(NOT_FOUND, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, page.projectId, "MEMBER");
  if (denied) return denied;

  const parsed = movePageSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Choose where to move this page" }, { status: 400 });
  const { parentId } = parsed.data;

  const error = await prisma.$transaction(async (tx) => {
    // Locks the project, so two moves at the same moment can't put two pages inside each other
    await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${page.projectId} FOR UPDATE`;
    const pages = await tx.page.findMany({ where: { projectId: page.projectId }, select: { id: true, parentId: true } });
    const parentOf = new Map(pages.map((p) => [p.id, p.parentId]));
    if (parentId && !parentOf.has(parentId)) return "That page no longer exists in this project.";
    for (let at = parentId; at; at = parentOf.get(at) ?? null) {
      if (at === id) return "A page can't be moved inside itself.";
    }
    await tx.page.update({ where: { id }, data: { parentId } });
    return null;
  });
  if (error) return NextResponse.json({ error }, { status: 400 });
  return NextResponse.json({ ok: true });
}

/** Deletes one page. The pages under it move up a level. */
export async function DELETE(_req: NextRequest, context: Context) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const page = await prisma.page.findUnique({ where: { id }, select: { projectId: true } });
  if (!page) return NextResponse.json(NOT_FOUND, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, page.projectId, "MANAGER");
  if (denied) return denied;

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${page.projectId} FOR UPDATE`;
    const current = await tx.page.findUnique({ where: { id }, select: { parentId: true } });
    if (!current) return;
    await tx.page.updateMany({ where: { parentId: id }, data: { parentId: current.parentId } });
    await tx.page.delete({ where: { id } });
  });
  return NextResponse.json({ ok: true });
}
