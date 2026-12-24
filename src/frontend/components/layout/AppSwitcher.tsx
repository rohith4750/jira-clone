"use client";

import React from "react";
import Link from "next/link";
import { Tooltip } from "@mui/material";
import { AppMark } from "@/frontend/components/ui/Logo";
import { APPS, type AppName } from "@/frontend/lib/apps";
import { cn } from "@/shared/utils";

/**
 * The apps, always visible at the top of the side menu. In a project, each opens the same project there.
 * `isRail` stacks the icons, for the collapsed menu.
 */
export function AppSwitcher({
  current,
  project,
  isRail,
  onNavigate,
}: {
  current: AppName;
  project: { key: string; githubRepo: string | null } | null;
  isRail: boolean;
  onNavigate: () => void;
}) {
  const hrefFor = (app: (typeof APPS)[number]) => {
    if (!project) return app.href;
    if (app.name === "PyDocs") return `/projects/${project.key}/pages`;
    // PyRepo is switched off
    // Without a repository there is nothing to open, so it shows the list, where one can be created
    // if (app.name === "PyRepo") return project.githubRepo ? `/repos/${project.key}` : app.href;
    return `/projects/${project.key}/board`;
  };

  return (
    <nav aria-label="Apps" className={cn("grid shrink-0 gap-1 border-b border-white/10 p-2", isRail ? "grid-cols-1 px-1.5" : /* PyRepo is switched off: "grid-cols-3" */ "grid-cols-2")}>
      {APPS.map((app) => {
        const isCurrent = app.name === current;
        return (
          <Tooltip key={app.name} title={`${app.name}: ${app.description}`} placement={isRail ? "right" : "bottom"} arrow describeChild>
            <Link
              href={hrefFor(app)}
              onClick={onNavigate}
              aria-label={isRail ? app.label : undefined}
              aria-current={isCurrent ? "true" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-semibold leading-none ring-1 ring-inset transition",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#54cedc]",
                isRail ? "h-9" : "h-[52px]",
                isCurrent ? "bg-white/15 text-white ring-[#0e9cb0]" : "text-white/75 ring-transparent hover:bg-white/10 hover:text-white"
              )}
            >
              <AppMark app={app.name} size={20} dark />
              {!isRail && app.label}
            </Link>
          </Tooltip>
        );
      })}
    </nav>
  );
}
