"use client";

import React, { useEffect, useState } from "react";
import { Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";
import { PyDatePicker } from "@/frontend/components/ui/PyDatePicker";
import type { CustomFieldDTO } from "@/shared/types/api";

/** Input for one custom field. An empty string means the field has no value. */
export function CustomFieldInput({
  field,
  value,
  onChange,
  disabled = false,
  label,
  commitOnBlur = false,
}: {
  field: CustomFieldDTO;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  /** Report typed text only when the user leaves the input or presses Enter */
  commitOnBlur?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  if (field.type === "CHECKBOX") {
    return (
      <FormControlLabel
        label={label ?? "Yes"}
        disabled={disabled}
        control={
          <Checkbox
            size="small"
            checked={value === "true"}
            onChange={(e) => onChange(e.target.checked ? "true" : "")}
            slotProps={{ input: { "aria-label": field.name } }}
          />
        }
      />
    );
  }

  if (field.type === "DATE") {
    return <PyDatePicker label={label} value={value} onChange={onChange} disabled={disabled} />;
  }

  if (field.type === "SELECT") {
    // A saved choice stays visible after it is removed from the field's options
    const options = value && !field.options.includes(value) ? [...field.options, value] : field.options;
    return (
      <TextField
        select
        fullWidth
        size="small"
        label={label}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        slotProps={{
          inputLabel: { shrink: true },
          select: { displayEmpty: true, notched: Boolean(label), inputProps: { "aria-label": field.name } },
        }}
      >
        <MenuItem value="">
          <span className="text-ink-muted">None</span>
        </MenuItem>
        {options.map((option) => (
          <MenuItem key={option} value={option}>
            {option}
          </MenuItem>
        ))}
      </TextField>
    );
  }

  const commit = () => {
    if (draft.trim() !== value) onChange(draft.trim());
  };
  return (
    <TextField
      fullWidth
      size="small"
      label={label}
      type={field.type === "NUMBER" ? "number" : "text"}
      disabled={disabled}
      value={commitOnBlur ? draft : value}
      onChange={(e) => (commitOnBlur ? setDraft(e.target.value) : onChange(e.target.value))}
      onBlur={commitOnBlur ? commit : undefined}
      onKeyDown={(e) => {
        if (commitOnBlur && e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      slotProps={{ htmlInput: { "aria-label": field.name, maxLength: 500, step: "any" } }}
    />
  );
}
