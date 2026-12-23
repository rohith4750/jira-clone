import React from "react";
import { cn } from "@/shared/utils";

export function ToolbarButton({
  label,
  active,
  ...props
}: { label: string; active?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      // Keeps the text selected while the button is pressed
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        "flex items-center rounded p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink disabled:opacity-40",
        active && "bg-surface-muted text-brand-600"
      )}
      {...props}
    />
  );
}
