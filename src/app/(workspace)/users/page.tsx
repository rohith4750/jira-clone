"use client";

import React, { useState } from "react";
import {
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  IconButton,
  MenuItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Check, Minus, Pencil, Plus, Shield, Trash2, Users } from "lucide-react";
import { useGetUsersQuery, useUpdateUserMutation } from "@/frontend/api/services/workspace-api";
import { useAppActions, useCurrentUser } from "@/frontend/store/hooks";
import { Avatar, RoleBadge } from "@/frontend/components/ui/Badges";
import { DeleteUserDialog } from "@/frontend/components/users/DeleteUserDialog";
import { UserFormModal } from "@/frontend/components/users/UserFormModal";
import { PERMISSION_MATRIX } from "@/shared/constants";
import type { SafeUser } from "@/shared/types";
import { UserRole } from "@prisma/client";

export default function UsersPage() {
  const { user: me } = useCurrentUser();
  const { toast } = useAppActions();
  const { data: users = [], isLoading: loading } = useGetUsersQuery();
  const [updateUser] = useUpdateUserMutation();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<SafeUser | null>(null);
  const [deleting, setDeleting] = useState<SafeUser | null>(null);

  const isAdmin = me?.role === "ADMIN";

  async function updateRole(userId: string, newRole: UserRole) {
    const { error } = await updateUser({ id: userId, role: newRole });
    if (!error) toast(`Updated role to ${newRole}`);
  }

  async function toggleActive(u: SafeUser) {
    const { error } = await updateUser({ id: u.id, isActive: !u.isActive });
    if (!error) toast(`${u.name} ${!u.isActive ? "reactivated" : "deactivated"}`);
  }

  return (
    <Box sx={{ maxWidth: 1280, mx: "auto", p: { xs: 2.5, lg: 3.5 }, display: "flex", flexDirection: "column", gap: 3 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Users &amp; Roles</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Manage team members, workspace access levels, and RBAC permissions.
          </Typography>
        </Box>
        {isAdmin && (
          <Button variant="contained" startIcon={<Plus size={15} />} onClick={() => setAdding(true)}>
            Add Team Member
          </Button>
        )}
      </Box>

      {/* Team Directory MUI Table */}
      <Card>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2.5, py: 1.75, borderBottom: 1, borderColor: "divider" }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 1 }}>
            <Users size={16} className="text-[#1a6fbe]" /> Team Directory ({users.length})
          </Typography>
          {!isAdmin && (
            <Typography variant="caption" color="text.secondary">
              Read-only (Admin role required to edit)
            </Typography>
          )}
        </Box>

        {loading ? (
          <Box sx={{ display: "flex", height: 200, alignItems: "center", justifyContent: "center" }}>
            <CircularProgress />
          </Box>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Member</TableCell>
                  <TableCell>Department / Title</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Assigned</TableCell>
                  <TableCell>Status</TableCell>
                  {isAdmin && <TableCell align="right">Active</TableCell>}
                  {isAdmin && <TableCell align="right">Actions</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id} hover sx={{ opacity: u.isActive ? 1 : 0.55 }}>
                    <TableCell>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 0.5 }}>
                        <Avatar name={u.name} color={u.avatarColor} size="md" />
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {u.name}{" "}
                            {u.id === me?.id && (
                              <Typography component="span" variant="caption" color="primary.main" sx={{ fontWeight: 700 }}>
                                (you)
                              </Typography>
                            )}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">{u.email}</Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>{u.title}</Typography>
                      <Typography variant="caption" color="text.secondary">{u.department}</Typography>
                    </TableCell>
                    <TableCell>
                      {isAdmin && u.id !== me?.id ? (
                        <TextField
                          select
                          size="small"
                          value={u.role}
                          onChange={(e) => updateRole(u.id, e.target.value as UserRole)}
                          sx={{ minWidth: 120 }}
                        >
                          <MenuItem value="ADMIN">Admin</MenuItem>
                          <MenuItem value="MANAGER">Manager</MenuItem>
                          <MenuItem value="MEMBER">Member</MenuItem>
                          <MenuItem value="VIEWER">Viewer</MenuItem>
                        </TextField>
                      ) : (
                        <RoleBadge role={u.role} />
                      )}
                    </TableCell>
                    <TableCell sx={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
                      {u._count?.assignedTickets ?? 0} tickets
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        color={u.isActive ? "success" : "default"}
                        label={u.isActive ? "Active" : "Disabled"}
                        variant={u.isActive ? "filled" : "outlined"}
                        sx={{ height: 22, fontSize: "0.68rem" }}
                      />
                    </TableCell>
                    {isAdmin && (
                      <TableCell align="right">
                        <Switch
                          size="small"
                          checked={u.isActive}
                          disabled={u.id === me?.id}
                          onChange={() => toggleActive(u)}
                        />
                      </TableCell>
                    )}
                    {isAdmin && (
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        <Tooltip title="Edit" arrow>
                          <IconButton size="small" aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}>
                            <Pencil size={15} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={u.id === me?.id ? "You can't delete your own account" : "Delete"} arrow>
                          <span>
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={`Delete ${u.name}`}
                              disabled={u.id === me?.id}
                              onClick={() => setDeleting(u)}
                            >
                              <Trash2 size={15} />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Role Permissions Matrix */}
      <Card>
        <Box sx={{ px: 2.5, py: 1.75, borderBottom: 1, borderColor: "divider" }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 1 }}>
            <Shield size={16} className="text-[#1a6fbe]" /> Role Permissions Matrix
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Enforced server-side on every API route and workflow transition.
          </Typography>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Capability</TableCell>
                <TableCell align="center">Admin</TableCell>
                <TableCell align="center">Manager</TableCell>
                <TableCell align="center">Member</TableCell>
                <TableCell align="center">Viewer</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {PERMISSION_MATRIX.map((row) => (
                <TableRow key={row.capability} hover>
                  <TableCell sx={{ fontWeight: 500 }}>{row.capability}</TableCell>
                  {(["ADMIN", "MANAGER", "MEMBER", "VIEWER"] as const).map((r) => (
                    <TableCell key={r} align="center">
                      {row[r] ? (
                        <Check size={16} className="mx-auto text-[#1f9d6b]" />
                      ) : (
                        <Minus size={14} className="mx-auto text-ink-muted/40" />
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {adding && <UserFormModal onClose={() => setAdding(false)} />}
      {editing && (
        <UserFormModal user={editing} isSelf={editing.id === me?.id} onClose={() => setEditing(null)} />
      )}
      {deleting && <DeleteUserDialog user={deleting} onClose={() => setDeleting(null)} />}
    </Box>
  );
}
