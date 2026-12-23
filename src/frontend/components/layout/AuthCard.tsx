import React from "react";
import Link from "next/link";
import { Box, Typography } from "@mui/material";
import { PyTicketLogo } from "@/frontend/components/ui/Logo";

/** Centered form for the signed-out pages that recover an account. */
export function AuthCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: "flex", minHeight: "100dvh", bgcolor: "background.default", px: 3, py: 4 }}>
      <Box sx={{ m: "auto", width: "100%", maxWidth: 360 }}>
        <Box sx={{ mb: 3 }}>
          <PyTicketLogo />
        </Box>
        <Typography variant="h5" component="h1" color="text.primary" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
          {description}
        </Typography>
        {children}
        <Typography variant="caption" align="center" sx={{ display: "block", mt: 3 }}>
          <Link href="/login" className="font-semibold text-[#1a6fbe] hover:underline dark:text-[#6face0]">
            Back to sign in
          </Link>
        </Typography>
      </Box>
    </Box>
  );
}
