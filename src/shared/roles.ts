import type { UserRole } from "@prisma/client";
import { ROLE_RANK } from "@/shared/constants";

/** Roles a project can give someone. Admin is workspace-wide only. */
export const PROJECT_ROLES = ["MANAGER", "MEMBER", "VIEWER"] as const satisfies readonly UserRole[];

/** False while the role is still loading. */
export function roleAtLeast(role: UserRole | null | undefined, minRole: UserRole): boolean {
  return Boolean(role) && ROLE_RANK[role as UserRole] >= ROLE_RANK[minRole];
}
