"use client";

import React from "react";
import { MenuItem, TextField } from "@mui/material";
import { useSetProjectRoleMutation } from "@/frontend/api/services/projects-api";
import { useGetUsersQuery } from "@/frontend/api/services/workspace-api";
import { Avatar } from "@/frontend/components/ui/Badges";
import { useBusy } from "@/frontend/hooks/useBusy";
import { PROJECT_ROLES } from "@/shared/roles";
import { useAppActions, useCurrentUser } from "@/frontend/store/hooks";
import type { ProjectDetailDTO } from "@/shared/types/api";

const label = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

export function ProjectMembersSettings({ project, canManage }: { project: ProjectDetailDTO; canManage: boolean }) {
  const { user: me } = useCurrentUser();
  const { toast } = useAppActions();
  const { run, isBusy } = useBusy();
  const { data: users = [] } = useGetUsersQuery();
  const [setProjectRole] = useSetProjectRoleMutation();
  const overrides = new Map(project.members.map((m) => [m.userId, m.roleOverride]));

  async function changeRole(userId: string, name: string, role: string | null) {
    const { error } = await setProjectRole({ projectKey: project.key, userId, role });
    if (!error) toast(role ? `${name} is now a ${label(role)} in ${project.key}` : `${name} now uses their workspace role`);
  }

  return (
    <section className="card p-5 space-y-4">
      <div>
        <h2 className="text-base font-bold text-ink">Project Access</h2>
        <p className="text-xs text-ink-muted">
          Give someone a different role in this project. Viewers can read, Members can edit tickets, and Managers can also change
          sprints, releases and settings. Workspace admins have full access everywhere.
        </p>
      </div>

      <div className="divide-y divide-border">
        {users
          .filter((u) => u.isActive)
          .map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-3 py-2.5 text-xs">
              <Avatar name={u.name} color={u.avatarColor} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{u.name}</p>
                <p className="truncate text-ink-muted">{u.email}</p>
              </div>
              <TextField
                select
                size="small"
                sx={{ minWidth: 210 }}
                disabled={!canManage || u.role === "ADMIN" || u.id === me?.id || isBusy(u.id)}
                value={u.role === "ADMIN" ? "" : overrides.get(u.id) ?? ""}
                onChange={(e) => run(u.id, () => changeRole(u.id, u.name, e.target.value || null))}
                slotProps={{ select: { displayEmpty: true, inputProps: { "aria-label": `Role of ${u.name}` } } }}
              >
                <MenuItem value="">Workspace role ({label(u.role)})</MenuItem>
                {PROJECT_ROLES.map((role) => (
                  <MenuItem key={role} value={role}>
                    {label(role)}
                  </MenuItem>
                ))}
              </TextField>
            </div>
          ))}
      </div>
    </section>
  );
}
