"use client";

import React, { useId } from "react";
import { Select } from "@mui/material";
import { cn } from "@/shared/utils";

// The parts every screen is built from, so they all look and behave the same.

export type Tone = "blue" | "green" | "amber" | "red" | "violet" | "gray";

/** Written out in full, because Tailwind drops classes it can't find in the code */
export const TONE_CLASS: Record<Tone, string> = {
  blue: "tone-blue",
  green: "tone-green",
  amber: "tone-amber",
  red: "tone-red",
  violet: "tone-violet",
  gray: "tone-gray",
};

/** The top of a page: its name, what it is for, and its main actions */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold leading-8 text-ink">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** A card with a heading. Its content runs edge to edge, so rows can fill the width. */
export function Section({
  title,
  count,
  description,
  actions,
  className,
  children,
}: {
  title: string;
  count?: number;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label={title} className={cn("card overflow-hidden", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="flex items-center gap-2 text-[15px] font-bold leading-6 text-ink">
            {title}
            {count !== undefined && <span className="count">{count}</span>}
          </h2>
          {description && <p className="mt-0.5 max-w-2xl text-[13px] leading-5 text-ink-muted">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** In place of an empty list: what is missing, and what to do about it */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  tone = "blue",
  className,
}: {
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <span className={cn("icon-tile h-12 w-12", TONE_CLASS[tone])}>
        <Icon size={22} />
      </span>
      <div className="max-w-md space-y-1">
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        {children && <div className="text-[13px] leading-5 text-ink-muted">{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** How much is done. Put the numbers in text beside it too. */
export function ProgressBar({ value, label, className }: { value: number; label: string; className?: string }) {
  const percent = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-muted", className)}
    >
      <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${percent}%` }} />
    </div>
  );
}

/** A form control under its label */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label className="block">
        <span className="field-label">{label}</span>
        {children}
      </label>
      {hint && <p className="mt-1.5 text-[12px] leading-4 text-ink-muted">{hint}</p>}
    </div>
  );
}

/** A dropdown under its label. In a toolbar the label can be for screen readers only. */
export function SelectField({
  label,
  hideLabel = false,
  value,
  onChange,
  required,
  disabled,
  className,
  children,
}: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  /** MenuItems */
  children: React.ReactNode;
}) {
  const labelId = useId();
  return (
    <div className={className}>
      <span id={labelId} className={hideLabel ? "sr-only" : "field-label"}>
        {label}
      </span>
      <Select
        fullWidth
        displayEmpty
        size="small"
        labelId={labelId}
        value={value}
        required={required}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </Select>
    </div>
  );
}
