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
      _count: {
        select: {
          assignedTickets: true,
          reportedTickets: true,
        },
      },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ users });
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
    },
    select: SAFE_USER_SELECT,
  });

  // Add to existing projects
  const projects = await prisma.project.findMany({ select: { id: true } });
  if (projects.length > 0) {
    await prisma.projectMember.createMany({
      data: projects.map((p) => ({ projectId: p.id, userId: user.id, role: user.role })),
      skipDuplicates: true,
    });
  }

  return NextResponse.json({ user }, { status: 201 });
}
