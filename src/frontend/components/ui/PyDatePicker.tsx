"use client";

import React from "react";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { format, isValid, parseISO } from "date-fns";

/**
 * Clean Material UI X DatePicker aligned to PyTicket's 36px / 6px spec.
 * Keeps MUI X's native CalendarHeader layout untouched so the month/year
 * label and both < > navigation arrows always align cleanly on every viewport.
 */
export function PyDatePicker({
  label,
  value,
  onChange,
  disabled = false,
  fullWidth = true,
}: {
  label?: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  fullWidth?: boolean;
}) {
  const parsed = value ? parseISO(value.slice(0, 10)) : null;
  const dateValue = parsed && isValid(parsed) ? parsed : null;

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <DatePicker
        label={label}
        value={dateValue}
        disabled={disabled}
        format="MMM d, yyyy"
        onChange={(newDate) => {
          if (newDate && isValid(newDate)) {
            onChange(format(newDate, "yyyy-MM-dd"));
          } else {
            onChange("");
          }
        }}
        slotProps={{
          textField: {
            size: "small",
            fullWidth,
            slotProps: {
              inputLabel: { shrink: true },
            },
            sx: {
              "& .MuiPickersOutlinedInput-root, & .MuiOutlinedInput-root": {
                height: 36,
                minHeight: 36,
                borderRadius: "6px",
                fontSize: "0.8125rem",
                backgroundColor: "var(--surface-elevated)",
              },
              "& .MuiPickersSectionList-root": {
                padding: "0 2px",
                fontSize: "0.8125rem",
              },
              "& .MuiIconButton-root": {
                padding: "4px",
              },
            },
          },
          actionBar: {
            actions: ["clear", "today"],
          },
          popper: {
            placement: "top-start",
            modifiers: [
              { name: "offset", options: { offset: [0, 2] } },
              {
                name: "flip",
                enabled: true,
                options: {
                  fallbackPlacements: ["bottom-start", "top-end", "bottom-end"],
                },
              },
              {
                name: "preventOverflow",
                enabled: true,
                options: {
                  boundary: "viewport",
                  padding: 12,
                },
              },
            ],
            sx: {
              zIndex: 1500,
              "& .MuiPaper-root": {
                borderRadius: "8px",
                border: "1px solid var(--border)",
                boxShadow: "0 12px 28px rgba(10, 37, 64, 0.18)",
                transform: "scale(0.88)",
                transformOrigin: "bottom left",
              },
              "& .MuiPickersDay-root": {
                borderRadius: "6px",
              },
              "& .MuiPickersDay-root.Mui-selected": {
                backgroundColor: "#1a6fbe",
                color: "#ffffff",
                fontWeight: 700,
                "&:hover": {
                  backgroundColor: "#0e5aa0",
                },
              },
              "& .MuiDialogActions-root": {
                padding: "4px 12px 8px",
                borderTop: "1px solid var(--border)",
                "& .MuiButton-root": {
                  height: 30,
                  minHeight: 30,
                  fontSize: "0.75rem",
                  padding: "0 10px",
                },
              },
            },
          },
        }}
      />
    </LocalizationProvider>
  );
}
