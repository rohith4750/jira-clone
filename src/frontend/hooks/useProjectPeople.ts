import { useMemo } from "react";
import { useGetUsersQuery } from "@/frontend/api/services/workspace-api";
import type { SafeUser } from "@/shared/types";
import type { ProjectDetailDTO } from "@/shared/types/api";

const NO_USERS: SafeUser[] = [];

/** The people who can open a project: those added to it, and every workspace admin. */
export function useProjectPeople(project: Pick<ProjectDetailDTO, "members"> | undefined) {
  const { data: users = NO_USERS, isLoading } = useGetUsersQuery();
  const members = project?.members;
  const people = useMemo(() => {
    if (!members) return NO_USERS;
    const ids = new Set(members.map((m) => m.userId));
    return users.filter((u) => u.role === "ADMIN" || ids.has(u.id));
  }, [users, members]);
  return { people, isLoading: isLoading || !members };
}
