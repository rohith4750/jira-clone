import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { hashPassword, requireApiAuth, SAFE_USER_SELECT } from "@/backend/auth";
import { createUserSchema } from "@/backend/validations";
import { AVATAR_COLORS } from "@/shared/utils";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const users = await prisma.user.findMany({
    select: {
      ...SAFE_USER_SELECT,
      // Only admins manage who can open what
      ...(auth.session.role === "ADMIN" ? { projectMembers: { select: { projectId: true } } } : {}),
      _count: {
        select: {
          assignedTickets: true,
          reportedTickets: true,
        },
      },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({
    users: users.map(({ projectMembers, ...user }) => ({
      ...user,
      ...(projectMembers ? { projectIds: projectMembers.map((m) => m.projectId) } : {}),
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth("ADMIN");
  if (auth.error) return auth.error;

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "User with this email already exists" }, { status: 409 });
  }

  const projectIds = Array.from(new Set(parsed.data.projectIds));
  if ((await prisma.project.count({ where: { id: { in: projectIds } } })) !== projectIds.length) {
    return NextResponse.json({ error: "One of these projects no longer exists" }, { status: 400 });
  }

  const count = await prisma.user.count();
  const passwordHash = await hashPassword(parsed.data.password);

  const user = await prisma.user.create({
    data: {
      name: parsed.data.name.trim(),
      email,
      passwordHash,
      role: parsed.data.role,
      title: parsed.data.title,
      department: parsed.data.department,
      avatarColor: parsed.data.avatarColor || AVATAR_COLORS[count % AVATAR_COLORS.length],
      projectMembers: { create: projectIds.map((projectId) => ({ projectId })) },
    },
    select: SAFE_USER_SELECT,
  });

  return NextResponse.json({ user }, { status: 201 });
}
