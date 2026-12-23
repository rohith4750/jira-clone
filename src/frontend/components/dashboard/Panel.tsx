import React from "react";
import Link from "next/link";
import { Box, Button, Card, Typography } from "@mui/material";
import { ArrowRight } from "lucide-react";

/** An Overview card. It fills its grid cell, so cards in a row line up; a long list scrolls inside it. */
export function Panel({
  title,
  count,
  subtitle,
  href,
  linkLabel = "See all",
  wide = false,
  height,
  children,
}: {
  title: string;
  count?: number;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
  /** Takes two of the three columns on a large screen */
  wide?: boolean;
  height?: number;
  children: React.ReactNode;
}) {
  return (
    <Card
      component="section"
      aria-label={title}
      sx={{
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        height: height ? { xs: "auto", lg: height } : "100%",
        maxHeight: height,
        gridColumn: wide ? { lg: "span 2" } : undefined,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          flexShrink: 0,
          minHeight: 46,
          px: 2,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
          <Typography component="h2" variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          {count !== undefined && (
            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">
              {count}
            </span>
          )}
          {subtitle && <span className="truncate text-[11px] text-ink-muted">{subtitle}</span>}
        </Box>
        {href && (
          <Button component={Link} href={href} size="small" endIcon={<ArrowRight size={13} />} sx={{ flexShrink: 0 }}>
            {linkLabel}
          </Button>
        )}
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column" }}>{children}</Box>
    </Card>
  );
}

export function EmptyPanel({ icon: Icon, children }: { icon: React.ComponentType<{ size?: number }>; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center text-xs text-ink-muted">
      <Icon size={22} />
      {children}
    </div>
  );
}
