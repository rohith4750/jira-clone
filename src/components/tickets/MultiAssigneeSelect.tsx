"use client";

import React from "react";
import {
  Box,
  Checkbox,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Typography,
} from "@mui/material";
import { Avatar } from "@/components/ui/Badges";
import type { SafeUser } from "@/types";

export function MultiAssigneeSelect({
  users,
  value,
  onChange,
  label = "Assignees",
  disabled = false,
  fullWidth = true,
  size = "small",
}: {
  users: SafeUser[];
  value: string[];
  onChange: (nextIds: string[]) => void;
  label?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: "small" | "medium";
}) {
  const userMap = new Map(users.map((u) => [u.id, u]));

  return (
    <FormControl fullWidth={fullWidth} size={size} disabled={disabled}>
      {label && <InputLabel shrink>{label}</InputLabel>}
      <Select
        multiple
        displayEmpty
        notched={Boolean(label)}
        label={label || undefined}
        value={value}
        onChange={(e) => {
          const val = e.target.value;
          onChange(typeof val === "string" ? val.split(",").filter(Boolean) : val);
        }}
        renderValue={(selected) => {
          if (!selected || selected.length === 0) {
            return (
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.82rem" }}>
                Unassigned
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
                      disabled
                        ? undefined
                        : (ev) => {
                            ev.stopPropagation();
                            onChange(value.filter((x) => x !== id));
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
        {users.map((u) => {
          const checked = value.includes(u.id);
          return (
            <MenuItem key={u.id} value={u.id}>
              <Checkbox size="small" checked={checked} sx={{ p: 0.25 }} />
              <Avatar name={u.name} color={u.avatarColor} size="xs" />
              <Box sx={{ minWidth: 0 }}>
                <Typography noWrap sx={{ fontSize: "0.8rem", fontWeight: checked ? 600 : 500 }}>
                  {u.name}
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
            No team members available
          </MenuItem>
        )}
      </Select>
    </FormControl>
  );
}
