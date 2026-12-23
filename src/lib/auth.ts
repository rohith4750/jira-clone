import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getAuthSecretKey } from "@/lib/auth-secret";
import { ROLE_RANK } from "@/lib/constants";

export const SESSION_COOKIE_NAME = "pyticket_session";

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  avatarColor: string;
  title: string;
}

export const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  title: true,
  department: true,
  avatarColor: true,
  isActive: true,
  createdAt: true,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getAuthSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSecretKey());
    if (!payload.userId || !payload.email || !payload.role) return null;
    return {
      userId: String(payload.userId),
      email: String(payload.email),
      name: String(payload.name),
      role: payload.role as UserRole,
      avatarColor: String(payload.avatarColor || "#4f46e5"),
      title: String(payload.title || "Team Member"),
    };
  } catch {
    return null;
  }
}

const SESSION_CACHE_TTL_MS = 10_000;
const sessionUserCache = new Map<string, { user: SessionPayload; expiresAt: number }>();

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const now = Date.now();
  const cached = sessionUserCache.get(payload.userId);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  // Refresh role & active status from DB safely
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      avatarColor: true,
      title: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    sessionUserCache.delete(payload.userId);
    return null;
  }

  const resolved: SessionPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    avatarColor: user.avatarColor,
    title: user.title,
  };

  if (sessionUserCache.size > 500) {
    sessionUserCache.clear();
  }
  sessionUserCache.set(payload.userId, {
    user: resolved,
    expiresAt: now + SESSION_CACHE_TTL_MS,
  });

  return resolved;
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await signSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

export function hasMinRole(userRole: UserRole, minRole: UserRole): boolean {
  return ROLE_RANK[userRole] >= ROLE_RANK[minRole];
}

export async function requireApiAuth(minRole?: UserRole): Promise<
  | { session: SessionPayload; error?: undefined }
  | { session?: undefined; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  }
  if (minRole && !hasMinRole(session.role, minRole)) {
    return {
      error: NextResponse.json(
        { error: `Insufficient permissions. Requires ${minRole} role or higher.` },
        { status: 403 }
      ),
    };
  }
  return { session };
}
