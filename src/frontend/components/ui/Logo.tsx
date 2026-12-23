"use client";

import React from "react";
import type { AppName } from "@/frontend/lib/apps";
import { cn } from "@/shared/utils";

type LogoName = AppName | "PySuite";

/** Each mark is an outline and an accent. PyTicket's is the same shape as `public/favicon.svg`. */
const MARKS: Record<LogoName, { outline: string; accent: string }> = {
  PySuite: {
    outline: "M5 3h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM15 13h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2zM5 13h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z",
    accent: "M17 4v6M14 7h6",
  },
  PyTicket: {
    outline: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z",
    accent: "M8.5 12.2l2.4 2.4 4.6-5",
  },
  PyDocs: {
    outline: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5",
    accent: "M9 13h6M9 17h4",
  },
  PyRepo: {
    outline: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    accent: "M10 9l-3 3 3 3M14 9l3 3-3 3",
  },
};

export function AppMark({ app, size = 24, dark = false }: { app: LogoName; size?: number; dark?: boolean }) {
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
      <path d={MARKS[app].outline} stroke="currentColor" strokeWidth="1.8" />
      <path d={MARKS[app].accent} stroke={dark ? "#54cedc" : "#0e9cb0"} strokeWidth="2.2" />
    </svg>
  );
}

/**
 * The mark and name of the suite or one of its apps.
 * - `iconOnly` shows just the mark, for the collapsed sidebar.
 * - `dark` is for navy surfaces.
 */
export function AppLogo({
  app = "PySuite",
  compact = false,
  iconOnly = false,
  dark = false,
  className,
}: {
  app?: LogoName;
  compact?: boolean;
  iconOnly?: boolean;
  dark?: boolean;
  className?: string;
}) {
  if (iconOnly) {
    return (
      <div
        role="img"
        aria-label={app}
        className={cn("flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15 shrink-0", className)}
      >
        <AppMark app={app} size={22} dark={dark} />
      </div>
    );
  }

  return (
    <div className={cn("inline-flex min-w-0 select-none items-center gap-2", className)}>
      <AppMark app={app} size={compact ? 26 : 32} dark={dark} />
      <span
        className={cn(
          "font-extrabold leading-none tracking-tight",
          compact ? "text-lg" : "text-2xl",
          dark ? "text-white" : "text-ink"
        )}
      >
        {app}
      </span>
    </div>
  );
}
