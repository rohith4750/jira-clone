"use client";

import React, { useState } from "react";
import { Drawer } from "@mui/material";
import { useAppActions, useAppSelector } from "@/frontend/store/hooks";
import { TicketDetailPanel } from "@/frontend/components/tickets/TicketDetailPanel";

export function TicketDrawer() {
  const activeTicketKey = useAppSelector((s) => s.ui.activeTicketKey);
  const { closeTicket } = useAppActions();
  const [maximized, setMaximized] = useState(false);

  function handleClose() {
    setMaximized(false);
    closeTicket();
  }

  return (
    <Drawer
      anchor="right"
      open={Boolean(activeTicketKey)}
      onClose={handleClose}
      slotProps={{
        paper: {
          sx: {
            width: maximized
              ? "100vw"
              : { xs: "100%", md: 820, lg: 920 },
            maxWidth: "100vw",
            borderLeft: maximized ? 0 : 1,
            borderColor: "divider",
            boxShadow: "-12px 0 36px rgba(10, 37, 64, 0.16)",
            transition: "width 220ms cubic-bezier(0.2, 0, 0, 1)",
          },
        },
      }}
    >
      {activeTicketKey && (
        <TicketDetailPanel
          key={activeTicketKey}
          ticketKey={activeTicketKey}
          mode="drawer"
          onClose={handleClose}
          maximized={maximized}
          onToggleMaximize={() => setMaximized((v) => !v)}
        />
      )}
    </Drawer>
  );
}
