"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  MenuItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { Check, Minus, Plus, Shield, Users } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Avatar, RoleBadge } from "@/components/ui/Badges";
import { Modal } from "@/components/ui/Modal";
import { PERMISSION_MATRIX } from "@/lib/constants";
import type { SafeUser } from "@/types";
import { UserRole } from "@prisma/client";

export default function UsersPage() {
  const { user: me, toast } = useApp();
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("MEMBER");
  const [title, setTitle] = useState("Software Engineer");
  const [department, setDepartment] = useState("Engineering");
  const [creating, setCreating] = useState(false);

  const isAdmin = me?.role === "ADMIN";

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setUsers(d.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, role, title, department }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || "Could not add user", "error");
        return;
      }
      toast(`Added ${d.user.name} (${d.user.role})`);
      setModalOpen(false);
      setName("");
      setEmail("");
      setPassword("");
      loadUsers();
    } finally {
      setCreating(false);
    }
  }

  async function updateRole(userId: string, newRole: UserRole) {
    const res = await fetch(`/api/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    });
    const d = await res.json();
    if (res.ok) {
      toast(`Updated role to ${newRole}`);
      loadUsers();
    } else {
      toast(d.error || "Failed", "error");
    }
  }

  async function toggleActive(u: SafeUser) {
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const d = await res.json();
    if (res.ok) {
      toast(`${u.name} ${!u.isActive ? "reactivated" : "deactivated"}`);
      loadUsers();
    } else {
      toast(d.error || "Failed", "error");
    }
  }

  return (
    <Box sx={{ maxWidth: 1280, mx: "auto", p: { xs: 2.5, lg: 3.5 }, display: "flex", flexDirection: "column", gap: 3 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Users &amp; Roles</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Manage Pycube team members, workspace access levels, and RBAC permissions.
          </Typography>
        </Box>
        {isAdmin && (
          <Button variant="contained" startIcon={<Plus size={15} />} onClick={() => setModalOpen(true)}>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Team Member">
        <Box component="form" onSubmit={handleCreateUser} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
            <TextField label="Full Name" required size="small" value={name} onChange={(e) => setName(e.target.value)} />
            <TextField select label="Role" required size="small" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              <MenuItem value="ADMIN">Admin</MenuItem>
              <MenuItem value="MANAGER">Manager</MenuItem>
              <MenuItem value="MEMBER">Member</MenuItem>
              <MenuItem value="VIEWER">Viewer</MenuItem>
            </TextField>
          </Box>
          <TextField label="Work Email" type="email" required size="small" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5 }}>
            <TextField label="Title" size="small" value={title} onChange={(e) => setTitle(e.target.value)} />
            <TextField label="Department" size="small" value={department} onChange={(e) => setDepartment(e.target.value)} />
          </Box>
          <TextField
            label="Temporary Password"
            type="password"
            required
            size="small"
            slotProps={{ htmlInput: { minLength: 6 } }}
            placeholder="Minimum 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Divider />
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
            <Button variant="outlined" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={creating} startIcon={creating ? <CircularProgress size={14} color="inherit" /> : null}>
              Create Member
            </Button>
          </Box>
        </Box>
      </Modal>
    </Box>
  );
}
