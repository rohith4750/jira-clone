import { NextRequest, NextResponse } from "next/server";
import prisma from "@/backend/prisma";
import { hashPassword, setSessionCookie } from "@/backend/auth";
import { registerSchema } from "@/backend/validations";
import { AVATAR_COLORS } from "@/shared/utils";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const userCount = await prisma.user.count();
    const passwordHash = await hashPassword(parsed.data.password);
    const avatarColor = AVATAR_COLORS[userCount % AVATAR_COLORS.length];

    const user = await prisma.user.create({
      data: {
        name: parsed.data.name.trim(),
        email,
        passwordHash,
        role: userCount === 0 ? "ADMIN" : "MEMBER",
        title: parsed.data.title?.trim() || "Team Member",
        department: parsed.data.department?.trim() || "Engineering",
        avatarColor,
      },
    });

    // Automatically add new user as member of existing projects
    const projects = await prisma.project.findMany({ select: { id: true } });
    if (projects.length > 0) {
      await prisma.projectMember.createMany({
        data: projects.map((p) => ({
          projectId: p.id,
          userId: user.id,
          role: user.role,
        })),
        skipDuplicates: true,
      });
    }

    await setSessionCookie({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatarColor: user.avatarColor,
      title: user.title,
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          title: user.title,
          department: user.department,
          avatarColor: user.avatarColor,
          isActive: user.isActive,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Unable to create account" }, { status: 500 });
  }
}
