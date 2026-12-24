"use client";

import React from "react";
import { MenuItem, TextField } from "@mui/material";

/** A menu that applies the picked option at once and then shows its label again. */
export function BulkSelect({
  label,
  options,
  onPick,
  disabled,
  title,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  onPick: (value: string, label: string) => void;
  disabled: boolean;
  title?: string;
}) {
  return (
    <span title={title}>
      <TextField
        select
        size="small"
        value=""
        disabled={disabled}
        sx={{ minWidth: 140 }}
        slotProps={{
          select: { displayEmpty: true, renderValue: () => label, inputProps: { "aria-label": label } },
        }}
      >
        {/* The value stays "", so picking is handled per option. This also lets "" itself be an option. */}
        {options.map((o) => (
          <MenuItem key={o.value} value={o.value} selected={false} onClick={() => onPick(o.value, o.label)}>
            {o.label}
          </MenuItem>
        ))}
      </TextField>
    </span>
  );
}
