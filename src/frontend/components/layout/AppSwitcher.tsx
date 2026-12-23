"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Divider, IconButton, Menu, MenuItem, Tooltip } from "@mui/material";
import { Check, LayoutGrid } from "lucide-react";
import { AppMark } from "@/frontend/components/ui/Logo";
import { APPS, type AppName } from "@/frontend/lib/apps";
import { useAppSelector } from "@/frontend/store/hooks";

/** Opens the other apps. In a project, it goes to the same project there. */
export function AppSwitcher({ current, projectKey }: { current: AppName; projectKey: string | null }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const isDark = useAppSelector((s) => s.ui.theme === "dark");

  const hrefFor = (app: (typeof APPS)[number]) => {
    if (!projectKey) return app.href;
    if (app.name === "PyDocs") return `/projects/${projectKey}/pages`;
    if (app.name === "PyRepo") return `/repos/${projectKey}`;
    return `/projects/${projectKey}/board`;
  };

  return (
    <>
      <Tooltip title="Switch app" arrow>
        <IconButton
          size="small"
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ color: "text.secondary" }}
          aria-label="Switch app"
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
        >
          <LayoutGrid size={18} />
        </IconButton>
      </Tooltip>
      <Menu open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { width: 290, mt: 0.5 } } }}>
        <li className="px-4 pb-2 pt-1 text-xs font-bold text-ink-muted">PySuite</li>
        <Divider />
        {APPS.map((app) => (
          <MenuItem key={app.name} component={Link} href={hrefFor(app)} selected={app.name === current} onClick={() => setAnchor(null)} sx={{ gap: 1.5, py: 1 }}>
            <AppMark app={app.name} size={26} dark={isDark} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold text-ink">{app.name}</span>
              <span className="block text-xs text-ink-muted">{app.description}</span>
            </span>
            {app.name === current && <Check size={15} className="text-ink-muted" />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
