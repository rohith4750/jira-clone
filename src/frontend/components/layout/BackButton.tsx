"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconButton, ListSubheader, Menu, MenuItem, Tooltip } from "@mui/material";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { labelOf, loadHistory, parentOf, saveHistory, visit, type PageHistory } from "@/frontend/lib/page-history";
import { useCurrentUser } from "@/frontend/store/hooks";

/** Goes to the page the user came from, and lists the last ones. On every page of the workspace. */
export function BackButton() {
  // Reading the query needs this boundary when a page is built ahead of time
  return (
    <Suspense fallback={<span className="w-[30px] shrink-0" />}>
      <BackControls />
    </Suspense>
  );
}

function BackControls() {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const page = query ? `${pathname}?${query}` : pathname;
  const { user } = useCurrentUser();
  const userId = user?.id;
  const [history, setHistory] = useState<PageHistory | null>(null);
  /** Pages opened before we know who the user is */
  const waiting = useRef<string[]>([]);
  const [menuAt, setMenuAt] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!userId) {
      waiting.current.push(page);
      return;
    }
    const next = [...waiting.current, page].reduce(visit, loadHistory(userId));
    waiting.current = [];
    saveHistory(next);
    setHistory(next);
  }, [userId, page]);

  const trail = history?.trail ?? [];
  const target = trail[trail.length - 2] ?? parentOf(page);
  const recent = (history?.recent ?? []).filter((p) => p !== page);
  const label = target ? `Back to ${labelOf(target)}` : "Back";

  return (
    <div className="flex shrink-0 items-center">
      <Tooltip title={label} arrow>
        {/* A disabled button shows no tooltip of its own */}
        <span>
          <IconButton size="small" disabled={!target} onClick={() => target && router.push(target)} aria-label={label} sx={{ color: "text.secondary" }}>
            <ArrowLeft size={18} />
          </IconButton>
        </span>
      </Tooltip>
      {recent.length > 0 && (
        <Tooltip title="Recent pages" arrow>
          <IconButton
            size="small"
            onClick={(e) => setMenuAt(e.currentTarget)}
            aria-label="Recent pages"
            aria-haspopup="menu"
            aria-expanded={Boolean(menuAt)}
            sx={{ display: { xs: "none", sm: "inline-flex" }, color: "text.secondary", px: 0.25 }}
          >
            <ChevronDown size={14} />
          </IconButton>
        </Tooltip>
      )}
      <Menu anchorEl={menuAt} open={Boolean(menuAt)} onClose={() => setMenuAt(null)} slotProps={{ paper: { sx: { minWidth: 220, maxWidth: 320 } } }}>
        <ListSubheader sx={{ lineHeight: "32px", fontSize: "0.72rem", bgcolor: "transparent" }}>Recent pages</ListSubheader>
        {recent.map((p) => (
          <MenuItem key={p} component={Link} href={p} onClick={() => setMenuAt(null)} sx={{ fontSize: "0.82rem" }}>
            <span className="truncate">{labelOf(p)}</span>
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}
