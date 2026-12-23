"use client";

import React from "react";
import { cn } from "@/shared/utils";

/** The ticket mark. Same shape as `public/favicon.svg`. */
function TicketMark({ size, dark }: { size: number; dark: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("shrink-0", dark ? "text-white" : "text-ink")}
    >
      <path
        d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M8.5 12.2l2.4 2.4 4.6-5" stroke={dark ? "#54cedc" : "#0e9cb0"} strokeWidth="2.2" />
    </svg>
  );
}

/**
 * PyTicket logo: the mark and the name.
 * - `iconOnly` shows just the mark, for the collapsed sidebar.
 * - `dark` is for navy surfaces.
 */
export function PyTicketLogo({
  compact = false,
  iconOnly = false,
  dark = false,
  className,
}: {
  compact?: boolean;
  iconOnly?: boolean;
  dark?: boolean;
  className?: string;
}) {
  if (iconOnly) {
    return (
      <div
        role="img"
        aria-label="PyTicket"
        className={cn("flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15 shrink-0", className)}
      >
        <TicketMark size={22} dark={dark} />
      </div>
    );
  }

  return (
    <div className={cn("inline-flex min-w-0 select-none items-center gap-2", className)}>
      <TicketMark size={compact ? 26 : 32} dark={dark} />
      <span
        className={cn(
          "font-extrabold leading-none tracking-tight",
          compact ? "text-lg" : "text-2xl",
          dark ? "text-white" : "text-ink"
        )}
      >
        PyTicket
      </span>
    </div>
  );
}
