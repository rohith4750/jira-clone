import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { EMPTY_PAGE } from "@/backend/page-content";
import { denyUnlessProjectAccess, denyUnlessProjectRole } from "@/backend/project-access";
import { createPageSchema } from "@/backend/validations";

const LIST_SELECT = { id: true, parentId: true, title: true };

const findProject = (key: string) =>
  prisma.project.findFirst({ where: { OR: [{ key: key.toUpperCase() }, { id: key }] }, select: { id: true } });

/** All of a project's pages, or with `q`, the ones whose title or text contains it. */
export async function GET(req: NextRequest, context: { params: Promise<{ key: string }> }) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const project = await findProject((await context.params).key);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectAccess(auth.session, project.id);
  if (denied) return denied;

  // % and _ would otherwise match anything
  const q = req.nextUrl.searchParams.get("q")?.trim().replace(/[\\%_]/g, "\\$&");
  const pages = await prisma.page.findMany({
    where: {
      projectId: project.id,
      ...(q
        ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { text: { contains: q, mode: "insensitive" } }] }
        : {}),
    },
    select: LIST_SELECT,
    orderBy: { createdAt: "asc" },
    ...(q ? { take: 50 } : {}),
  });
  return NextResponse.json({ pages });
}

export async function POST(req: NextRequest, context: { params: Promise<{ key: string }> }) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const project = await findProject((await context.params).key);
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const denied = await denyUnlessProjectRole(auth.session, project.id, "MEMBER");
  if (denied) return denied;

  const parsed = createPageSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid page" }, { status: 400 });
  }
  const { title, parentId } = parsed.data;

  if (parentId && !(await prisma.page.findFirst({ where: { id: parentId, projectId: project.id }, select: { id: true } }))) {
    return NextResponse.json({ error: "The parent page no longer exists in this project." }, { status: 400 });
  }

  const page = await prisma.page.create({
    data: {
      projectId: project.id,
      parentId,
      title,
      content: EMPTY_PAGE,
      createdById: auth.session.userId,
      updatedById: auth.session.userId,
    },
    select: LIST_SELECT,
  });
  return NextResponse.json({ page }, { status: 201 });
}
