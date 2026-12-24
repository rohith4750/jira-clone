"use client";

import React, { useState } from "react";
import { Box, Menu, MenuItem } from "@mui/material";
import { ChevronDown } from "lucide-react";
import { StatusPill } from "@/frontend/components/ui/Badges";
import type { TicketCardDTO, WorkflowStatusDTO } from "@/shared/types";

/** A ticket's status, which opens a menu to change it */
export function StatusMenu({
  ticket,
  statuses,
  onChange,
}: {
  ticket: TicketCardDTO;
  statuses: WorkflowStatusDTO[];
  onChange: (status: WorkflowStatusDTO) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-label={`Change status of ${ticket.key}, now ${ticket.status.name}`}
        onClick={(e) => setAnchor(e.currentTarget)}
        className="inline-flex shrink-0 items-center gap-0.5 rounded-full text-ink-muted hover:text-ink"
      >
        <StatusPill name={ticket.status.name} color={ticket.status.color} />
        <ChevronDown size={12} />
      </button>
      {/* Only while open: a list can have hundreds of these */}
      {anchor && <Menu open anchorEl={anchor} onClose={() => setAnchor(null)}>
        {statuses.map((s) => (
          <MenuItem
            key={s.id}
            dense
            selected={s.id === ticket.statusId}
            onClick={() => {
              setAnchor(null);
              onChange(s);
            }}
            sx={{ gap: 1 }}
          >
            <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: s.color, flexShrink: 0 }} />
            {s.name}
          </MenuItem>
        ))}
      </Menu>}
    </>
  );
}
