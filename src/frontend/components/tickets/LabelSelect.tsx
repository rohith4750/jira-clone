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
import type { LabelDTO } from "@/shared/types";

function LabelDot({ color }: { color: string }) {
  return (
    <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, flexShrink: 0 }} />
  );
}

export function LabelSelect({
  labels,
  value,
  onChange,
  label = "Labels",
  disabled = false,
  loading = false,
  commitOnClose = false,
}: {
  /** The project's labels. */
  labels: LabelDTO[];
  value: string[];
  onChange: (nextIds: string[]) => void | Promise<unknown>;
  label?: string;
  disabled?: boolean;
  loading?: boolean;
  /** Saves once when the menu closes, instead of on every tick. */
  commitOnClose?: boolean;
}) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const selectedIds = draft ?? value;
  const locked = disabled || saving;
  const labelMap = new Map(labels.map((l) => [l.id, l]));

  async function commit(next: string[]) {
    if ([...next].sort().join() === [...value].sort().join()) {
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
    <FormControl fullWidth size="small" disabled={locked}>
      {label && <InputLabel shrink>{label}</InputLabel>}
      <Select
        multiple
        displayEmpty
        notched={Boolean(label)}
        label={label || undefined}
        inputProps={{ "aria-label": "Labels" }}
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
          if (selected.length === 0) {
            return (
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.82rem" }}>
                {loading ? "Loading labels…" : "No labels"}
              </Typography>
            );
          }
          return (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.4 }}>
              {selected.map((id) => {
                const item = labelMap.get(id);
                if (!item) return null;
                return (
                  <Chip
                    key={id}
                    size="small"
                    icon={<LabelDot color={item.color} />}
                    label={item.name}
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
                      "& .MuiChip-icon": { ml: 0.9, mr: 0 },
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
          "& .MuiSelect-select": { height: "auto", minHeight: "36px !important", py: "4px" },
        }}
      >
        {labels.map((l) => {
          const checked = selectedIds.includes(l.id);
          return (
            <MenuItem key={l.id} value={l.id}>
              <Checkbox size="small" checked={checked} sx={{ p: 0.25 }} />
              <LabelDot color={l.color} />
              <Typography noWrap sx={{ fontSize: "0.8rem", fontWeight: checked ? 600 : 500 }}>
                {l.name}
              </Typography>
            </MenuItem>
          );
        })}
        {labels.length === 0 && (
          <MenuItem disabled value="">
            {loading ? "Loading labels…" : "This project has no labels"}
          </MenuItem>
        )}
      </Select>
    </FormControl>
  );
}
