"use client";

import React from "react";
import { Loader2 } from "lucide-react";

/** Button that swaps its icon for a spinner and disables itself while loading. */
export function LoadingButton({
  loading = false,
  icon,
  disabled,
  children,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <button {...props} type={type} disabled={disabled || loading} aria-busy={loading}>
      {loading ? <Loader2 size={13} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}
