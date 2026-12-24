import { NextResponse } from "next/server";
import type { Prisma, UserRole } from "@prisma/client";
import prisma from "@/backend/prisma";
import type { SessionPayload } from "@/backend/auth";
import { roleAtLeast } from "@/shared/roles";

/**
 * A project is open to workspace admins and to the people added to it, which is
 * what a ProjectMember row means. For everyone else it doesn't exist.
 */
export function visibleProjects(session: SessionPayload): Prisma.ProjectWhereInput {
  return session.role === "ADMIN" ? {} : { members: { some: { userId: session.userId } } };
}

/** The ids of those projects, or null for an admin, who sees them all. */
export async function getVisibleProjectIds(session: SessionPayload): Promise<Set<string> | null> {
  if (session.role === "ADMIN") return null;
  const rows = await prisma.projectMember.findMany({ where: { userId: session.userId }, select: { projectId: true } });
  return new Set(rows.map((r) => r.projectId));
}

/**
 * The user's role in each project they can open; the others are left out. A workspace
 * admin is an admin everywhere; anyone else has their project role if one is set, or
 * else their workspace role.
 */
export async function getProjectRoles(
  session: SessionPayload,
  projectIds: string[]
): Promise<Map<string, UserRole>> {
  const ids = Array.from(new Set(projectIds));
  if (session.role === "ADMIN") return new Map<string, UserRole>(ids.map((id) => [id, session.role]));
  if (ids.length === 0) return new Map();

  const memberships = await prisma.projectMember.findMany({
    where: { userId: session.userId, projectId: { in: ids } },
    select: { projectId: true, roleOverride: true },
  });
  return new Map(memberships.map((m) => [m.projectId, m.roleOverride ?? session.role]));
}

/** Null when the user can't open the project. */
export async function getProjectRole(session: SessionPayload, projectId: string): Promise<UserRole | null> {
  return (await getProjectRoles(session, [projectId])).get(projectId) ?? null;
}

/**
 * Every endpoint that reads or changes something inside a project must call this, once
 * it knows which project that is. Returns the error response, or null if allowed.
 */
export async function denyUnlessProjectRole(
  session: SessionPayload,
  projectIds: string | string[],
  minRole: UserRole
): Promise<NextResponse | null> {
  const ids = Array.isArray(projectIds) ? projectIds : [projectIds];
  const roles = await getProjectRoles(session, ids);
  if (ids.some((id) => !roles.has(id))) {
    return NextResponse.json({ error: "Not found, or you don't have access to this project." }, { status: 404 });
  }
  for (const role of roles.values()) {
    if (!roleAtLeast(role, minRole)) {
      return NextResponse.json(
        { error: `Insufficient permissions. Requires ${minRole} role or higher in this project.` },
        { status: 403 }
      );
    }
  }
  return null;
}

/** For reading: anyone who was given access may, whatever their role. */
export const denyUnlessProjectAccess = (session: SessionPayload, projectId: string) =>
  denyUnlessProjectRole(session, projectId, "VIEWER");

/** Whether every one of these users can open every one of these projects. */
export async function canAllOpenProjects(userIds: string[], projectIds: string[]): Promise<boolean> {
  const users = Array.from(new Set(userIds));
  const projects = Array.from(new Set(projectIds));
  if (users.length === 0 || projects.length === 0) return true;
  const allowed = await prisma.user.count({
    where: {
      id: { in: users },
      OR: [{ role: "ADMIN" }, { AND: projects.map((projectId) => ({ projectMembers: { some: { projectId } } })) }],
    },
  });
  return allowed === users.length;
}

export const NO_ACCESS_ASSIGNEE = "One of these people can't open this project. Give them access under Settings → Access first.";
