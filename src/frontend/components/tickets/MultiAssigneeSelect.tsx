"use client";

import React, { useState } from "react";
import {
  Box,
  Checkbox,
  Chip,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Typography,
} from "@mui/material";
import { useCurrentUser } from "@/frontend/store/hooks";
import { Avatar } from "@/frontend/components/ui/Badges";
import type { SafeUser } from "@/shared/types";

export function MultiAssigneeSelect({
  users,
  value,
  onChange,
  label = "Assignees",
  disabled = false,
  fullWidth = true,
  size = "small",
  loading = false,
  commitOnClose = false,
}: {
  users: SafeUser[];
  value: string[];
  onChange: (nextIds: string[]) => void | Promise<unknown>;
  label?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: "small" | "medium";
  /** Shows a loader while the people list is being fetched. */
  loading?: boolean;
  /** Saves once when the menu closes, instead of on every tick. */
  commitOnClose?: boolean;
}) {
  const { user: me } = useCurrentUser();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const selectedIds = draft ?? value;
  const locked = disabled || saving;
  const userMap = new Map(users.map((u) => [u.id, u]));
  // Current user first, so assigning yourself is quick
  const options = me
    ? [...users.filter((u) => u.id === me.id), ...users.filter((u) => u.id !== me.id)]
    : users;

  async function commit(next: string[]) {
    if (next.join() === value.join()) {
      setDraft(null);
      return;
    }
    setDraft(next);
    setSaving(true);
    try {
      await onChange(next);
    } finally {
      setSaving(false);
      setDraft(null);
    }
  }

  return (
    <FormControl fullWidth={fullWidth} size={size} disabled={locked}>
      {label && <InputLabel shrink>{label}</InputLabel>}
      <Select
        multiple
        displayEmpty
        notched={Boolean(label)}
        label={label || undefined}
        value={selectedIds}
        onChange={(e) => {
          const val = e.target.value;
          const next = typeof val === "string" ? val.split(",").filter(Boolean) : val;
          if (commitOnClose) setDraft(next);
          else void onChange(next);
        }}
        onClose={() => {
          if (commitOnClose && draft) void commit(draft);
        }}
        endAdornment={
          saving || loading ? <CircularProgress size={14} sx={{ mr: 3, flexShrink: 0 }} /> : undefined
        }
        renderValue={(selected) => {
          if (!selected || selected.length === 0) {
            return (
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.82rem" }}>
                {loading ? "Loading people…" : "Unassigned"}
              </Typography>
            );
          }
          return (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.4, py: 0 }}>
              {selected.map((id) => {
                const u = userMap.get(id);
                if (!u) return null;
                return (
                  <Chip
                    key={id}
                    size="small"
                    avatar={
                      <Box
                        component="span"
                        sx={{
                          width: 18,
                          height: 18,
                          borderRadius: "50%",
                          bgcolor: `${u.avatarColor} !important`,
                          color: "#fff !important",
                          display: "inline-flex !important",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "0.55rem",
                          fontWeight: 700,
                          ml: "4px !important",
                        }}
                      >
                        {u.name
                          .split(" ")
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()}
                      </Box>
                    }
                    label={u.name.split(" ")[0]}
                    onDelete={
                      locked
                        ? undefined
                        : (ev) => {
                            ev.stopPropagation();
                            const next = selectedIds.filter((x) => x !== id);
                            if (commitOnClose) void commit(next);
                            else void onChange(next);
                          }
                    }
                    onMouseDown={(ev) => ev.stopPropagation()}
                    sx={{
                      height: 22,
                      fontSize: "0.7rem",
                      fontWeight: 600,
                      borderRadius: "999px",
                      "& .MuiChip-label": { px: 0.75 },
                      "& .MuiChip-deleteIcon": { fontSize: 14, mr: 0.35 },
                    }}
                  />
                );
              })}
            </Box>
          );
        }}
        sx={{
          minHeight: 36,
          height: "auto",
          "& .MuiSelect-select": {
            height: "auto",
            minHeight: "36px !important",
            py: "4px",
          },
        }}
      >
        {options.map((u) => {
          const checked = selectedIds.includes(u.id);
          return (
            <MenuItem key={u.id} value={u.id}>
              <Checkbox size="small" checked={checked} sx={{ p: 0.25 }} />
              <Avatar name={u.name} color={u.avatarColor} size="xs" />
              <Box sx={{ minWidth: 0 }}>
                <Typography noWrap sx={{ fontSize: "0.8rem", fontWeight: checked ? 600 : 500 }}>
                  {u.name}
                  {u.id === me?.id ? " (you)" : ""}
                </Typography>
                <Typography noWrap sx={{ fontSize: "0.66rem", color: "text.secondary" }}>
                  {u.email}
                </Typography>
              </Box>
            </MenuItem>
          );
        })}
        {users.length === 0 && (
          <MenuItem disabled value="">
            {loading ? "Loading people…" : "No team members available"}
          </MenuItem>
        )}
      </Select>
    </FormControl>
  );
}
