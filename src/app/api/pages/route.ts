import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import type { DocsHomeDTO } from "@/shared/types/api";

/** The latest pages of all projects, or with `q`, the ones whose title or text contains it. */
export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  // % and _ would otherwise match anything
  const q = req.nextUrl.searchParams.get("q")?.trim().replace(/[\\%_]/g, "\\$&");
  const [pages, counts] = await Promise.all([
    prisma.page.findMany({
      where: q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { text: { contains: q, mode: "insensitive" } }] } : {},
      select: {
        id: true,
        title: true,
        editedAt: true,
        updatedBy: { select: { name: true } },
        project: { select: { key: true, name: true, color: true } },
      },
      orderBy: { editedAt: "desc" },
      take: q ? 50 : 20,
    }),
    prisma.page.groupBy({ by: ["projectId"], _count: true }),
  ]);
  const body: DocsHomeDTO = {
    pages: pages.map((p) => ({ ...p, editedAt: p.editedAt.toISOString() })),
    counts: Object.fromEntries(counts.map((c) => [c.projectId, c._count])),
  };
  return NextResponse.json(body);
}
