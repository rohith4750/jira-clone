"use client";

import React, { useState } from "react";
import { Alert, Autocomplete, Box, Button, CircularProgress, Divider, MenuItem, TextField } from "@mui/material";
import type { UserRole } from "@prisma/client";
import { getErrorMessage } from "@/frontend/api/errors";
import { useGetProjectsQuery } from "@/frontend/api/services/projects-api";
import { useUpdateUserMutation } from "@/frontend/api/services/workspace-api";
import { Modal } from "@/frontend/components/ui/Modal";
import { useAuthActions } from "@/frontend/hooks/useAuthActions";
import { useAppActions } from "@/frontend/store/hooks";
import type { SafeUser } from "@/shared/types";

/** Adds a team member, or edits `user` when given. Mount it only while open. */
export function UserFormModal({
  user,
  isSelf = false,
  onClose,
}: {
  user?: SafeUser;
  /** Admins can't change their own role, so they can't lock themselves out. */
  isSelf?: boolean;
  onClose: () => void;
}) {
  const { toast } = useAppActions();
  const { createUser } = useAuthActions();
  const [updateUser] = useUpdateUserMutation();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>(user?.role ?? "MEMBER");
  const [title, setTitle] = useState(user?.title ?? "Software Engineer");
  const [department, setDepartment] = useState(user?.department ?? "Engineering");
  const [projectIds, setProjectIds] = useState<string[]>(user?.projectIds ?? []);
  const { data: projects = [] } = useGetProjectsQuery({ compact: true });
  const seesAll = role === "ADMIN";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      if (user) {
        const fields = { name: name.trim(), email: email.trim(), title: title.trim(), department: department.trim() };
        // A failed save raises its own toast, and the form stays open
        const result = await updateUser({ id: user.id, ...fields, ...(isSelf ? {} : { role }), ...(seesAll ? {} : { projectIds }) });
        if (result.error) return;
        toast(`Updated ${fields.name}`);
      } else {
        const created = await createUser({ name, email, password, role, title, department, projectIds: seesAll ? [] : projectIds });
        toast(`Added ${created.name} (${created.role})`);
      }
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not add user"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={user ? `Edit ${user.name}` : "Add Team Member"}>
      <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
          <TextField
            label="Full Name"
            required
            autoFocus
            size="small"
            slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            select
            label="Role"
            required
            size="small"
            disabled={isSelf}
            helperText={isSelf ? "You can't change your own role" : undefined}
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            <MenuItem value="ADMIN">Admin</MenuItem>
            <MenuItem value="MANAGER">Manager</MenuItem>
            <MenuItem value="MEMBER">Member</MenuItem>
            <MenuItem value="VIEWER">Viewer</MenuItem>
          </TextField>
        </Box>
        <TextField
          label="Work Email"
          type="email"
          required
          size="small"
          helperText={user && email.trim() !== user.email ? "They will sign in with this new email" : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5 }}>
          <TextField label="Title" size="small" value={title} onChange={(e) => setTitle(e.target.value)} />
          <TextField
            label="Department"
            size="small"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />
        </Box>
        <Autocomplete
          multiple
          size="small"
          disableCloseOnSelect
          disabled={seesAll}
          options={projects}
          value={seesAll ? [] : projects.filter((p) => projectIds.includes(p.id))}
          onChange={(_e, chosen) => {
            // Keeps any project that isn't in the list, such as one created a moment ago
            const unlisted = projectIds.filter((id) => !projects.some((p) => p.id === id));
            setProjectIds([...unlisted, ...chosen.map((p) => p.id)]);
          }}
          getOptionLabel={(p) => p.name}
          getOptionKey={(p) => p.id}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Project access"
              helperText={seesAll ? "Admins can open every project" : "They see only these projects"}
            />
          )}
        />
        {!user && (
          <TextField
            label="Temporary Password"
            type="password"
            required
            size="small"
            autoComplete="new-password"
            slotProps={{ htmlInput: { minLength: 6 } }}
            placeholder="Minimum 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        <Divider />
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={14} color="inherit" /> : null}
          >
            {user ? "Save Changes" : "Create Member"}
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}
