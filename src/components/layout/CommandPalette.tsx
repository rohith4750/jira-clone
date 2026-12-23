"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  Divider,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  TextField,
  Typography,
} from "@mui/material";
import { BarChart3, FolderKanban, Plus, Search, Users, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { BlockedBadge, StatusPill, TypeIcon } from "@/components/ui/Badges";
import type { TicketCardDTO } from "@/types";

export function CommandPalette() {
  const { commandOpen, setCommandOpen, openTicket, openCreateTicket, user } = useApp();
  const [query, setQuery] = useState("");
  const [tickets, setTickets] = useState<TicketCardDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!commandOpen) {
      setQuery("");
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const url = query.trim()
          ? `/api/tickets?q=${encodeURIComponent(query.trim())}&limit=12&includeSubtasks=true`
          : `/api/tickets?limit=8`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          setTickets(data.tickets || []);
        }
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [commandOpen, query]);

  return (
    <Dialog
      open={commandOpen}
      onClose={() => setCommandOpen(false)}
      fullWidth
      maxWidth="sm"
      slotProps={{ paper: { sx: { mt: "-12vh", overflow: "hidden" } } }}
    >
      <Box sx={{ px: 2, py: 1.5, borderBottom: 1, borderColor: "divider", display: "flex", alignItems: "center", gap: 1 }}>
        <TextField
          autoFocus
          fullWidth
          size="small"
          variant="standard"
          placeholder="Search tickets by key (PYT-7), title, or comment…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            input: {
              disableUnderline: true,
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={17} className="text-ink-muted" />
                </InputAdornment>
              ),
              endAdornment: loading ? (
                <InputAdornment position="end">
                  <CircularProgress size={16} />
                </InputAdornment>
              ) : null,
            },
          }}
        />
        <IconButton size="small" onClick={() => setCommandOpen(false)}>
          <X size={16} />
        </IconButton>
      </Box>

      <Box sx={{ maxHeight: 420, overflowY: "auto", p: 1.25 }}>
        <Typography sx={{ px: 1.25, py: 0.5, fontSize: "0.64rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "text.secondary" }}>
          Quick Actions
        </Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0.75, mb: 1.5 }}>
          {user?.role !== "VIEWER" && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<Plus size={14} />}
              onClick={() => {
                setCommandOpen(false);
                openCreateTicket();
              }}
              sx={{ justifyContent: "flex-start" }}
            >
              Create ticket
            </Button>
          )}
          <Button
            size="small"
            variant="outlined"
            startIcon={<FolderKanban size={14} />}
            onClick={() => {
              setCommandOpen(false);
              router.push("/projects");
            }}
            sx={{ justifyContent: "flex-start" }}
          >
            Browse projects
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<BarChart3 size={14} />}
            onClick={() => {
              setCommandOpen(false);
              router.push("/reports");
            }}
            sx={{ justifyContent: "flex-start" }}
          >
            View reports
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<Users size={14} />}
            onClick={() => {
              setCommandOpen(false);
              router.push("/users");
            }}
            sx={{ justifyContent: "flex-start" }}
          >
            Users &amp; roles
          </Button>
        </Box>

        <Divider sx={{ my: 1 }} />

        <Typography sx={{ px: 1.25, py: 0.5, fontSize: "0.64rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "text.secondary" }}>
          {query.trim() ? `Matches (${tickets.length})` : "Recent Tickets"}
        </Typography>
        <List disablePadding>
          {tickets.map((t) => (
            <ListItemButton
              key={t.id}
              onClick={() => {
                setCommandOpen(false);
                openTicket(t.key);
              }}
              sx={{ borderRadius: "8px", gap: 1.25, py: 1 }}
            >
              <TypeIcon type={t.type} size={14} />
              <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: "0.72rem", fontWeight: 600, color: "text.secondary", flexShrink: 0 }}>
                {t.key}
              </Typography>
              <Typography noWrap sx={{ flex: 1, fontSize: "0.82rem", fontWeight: 500 }}>
                {t.title}
              </Typography>
              {t.isBlocked && <BlockedBadge compact />}
              <StatusPill name={t.status.name} color={t.status.color} />
            </ListItemButton>
          ))}
        </List>
        {!loading && tickets.length === 0 && (
          <Typography align="center" variant="caption" color="text.secondary" sx={{ display: "block", py: 4 }}>
            No tickets matched &ldquo;{query}&rdquo;
          </Typography>
        )}
      </Box>

      <Box
        sx={{
          px: 2,
          py: 1,
          borderTop: 1,
          borderColor: "divider",
          bgcolor: "action.hover",
          display: "flex",
          justifyContent: "space-between",
          fontSize: "0.68rem",
          color: "text.secondary",
        }}
      >
        <span>Click any ticket to open details in drawer</span>
        <span>Press ESC to close</span>
      </Box>
    </Dialog>
  );
}
