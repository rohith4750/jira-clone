import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/backend/prisma";
import { requireApiAuth } from "@/backend/auth";
import { createSavedSearchSchema } from "@/backend/validations";

const MAX_SAVED_SEARCHES = 30;
const SAVED_SEARCH_SELECT = { id: true, name: true, filters: true } satisfies Prisma.SavedSearchSelect;

/** Saved searches are private: every query here is limited to the signed-in user. */
export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const savedSearches = await prisma.savedSearch.findMany({
    where: { userId: auth.session.userId },
    select: SAVED_SEARCH_SELECT,
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ savedSearches });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const parsed = createSavedSearchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid search" }, { status: 400 });
  }

  const userId = auth.session.userId;
  if ((await prisma.savedSearch.count({ where: { userId } })) >= MAX_SAVED_SEARCHES) {
    return NextResponse.json(
      { error: `You can save up to ${MAX_SAVED_SEARCHES} searches. Delete one first.` },
      { status: 400 }
    );
  }

  try {
    const savedSearch = await prisma.savedSearch.create({
      data: { userId, name: parsed.data.name, filters: parsed.data.filters },
      select: SAVED_SEARCH_SELECT,
    });
    return NextResponse.json({ savedSearch }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: `You already have a search named "${parsed.data.name}".` }, { status: 409 });
    }
    throw err;
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { count } = await prisma.savedSearch.deleteMany({ where: { id, userId: auth.session.userId } });
  if (count === 0) return NextResponse.json({ error: "Saved search not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
