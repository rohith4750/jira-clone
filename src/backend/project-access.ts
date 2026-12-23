import { NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import prisma from "@/backend/prisma";
import type { SessionPayload } from "@/backend/auth";
import { roleAtLeast } from "@/shared/roles";

/**
 * The user's role in each project. A workspace admin is an admin everywhere;
 * anyone else has their project role if one is set, or else their workspace role.
 */
export async function getProjectRoles(
  session: SessionPayload,
  projectIds: string[]
): Promise<Map<string, UserRole>> {
  const ids = Array.from(new Set(projectIds));
  const roles = new Map<string, UserRole>(ids.map((id) => [id, session.role]));
  if (session.role === "ADMIN" || ids.length === 0) return roles;

  const overrides = await prisma.projectMember.findMany({
    where: { userId: session.userId, projectId: { in: ids }, roleOverride: { not: null } },
    select: { projectId: true, roleOverride: true },
  });
  for (const { projectId, roleOverride } of overrides) {
    if (roleOverride) roles.set(projectId, roleOverride);
  }
  return roles;
}

export async function getProjectRole(session: SessionPayload, projectId: string): Promise<UserRole> {
  return (await getProjectRoles(session, [projectId])).get(projectId) ?? session.role;
}

/**
 * Every endpoint that changes something inside a project must call this, once
 * it knows which project that is. Returns the error response, or null if allowed.
 */
export async function denyUnlessProjectRole(
  session: SessionPayload,
  projectIds: string | string[],
  minRole: UserRole
): Promise<NextResponse | null> {
  const roles = await getProjectRoles(session, Array.isArray(projectIds) ? projectIds : [projectIds]);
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
