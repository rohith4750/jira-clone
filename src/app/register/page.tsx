"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PyTicketLogo } from "@/components/ui/Logo";
import { useApp } from "@/components/providers/AppProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { refreshMe, toast } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("Engineering");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, title, department }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create account");
        return;
      }
      await refreshMe();
      toast(`Welcome to PyTicket, ${data.user.name}!`);
      router.push("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ display: "flex", height: "100dvh", overflow: "hidden", bgcolor: "background.default" }}>
      <Box
        className="pycube-hero-gradient"
        sx={{
          display: { xs: "none", lg: "flex" },
          width: "44%",
          flexShrink: 0,
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          p: 6,
          color: "#fff",
        }}
      >
        <Box sx={{ maxWidth: 360, textAlign: "center" }}>
          <Box sx={{ display: "flex", justifyContent: "center", mb: 3 }}>
            <PyTicketLogo dark showProductTag={false} className="scale-110" />
          </Box>
          <Typography
            sx={{ fontSize: "0.68rem", fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: "#54cedc", mb: 2 }}
          >
            PyTicket · Team Onboarding
          </Typography>
          <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.3, color: "#fff", mb: 3 }}>
            Join your Pycube engineering workspace.
          </Typography>
          <Box sx={{ maxWidth: 280, mx: "auto", textAlign: "left", display: "flex", flexDirection: "column", gap: 1.25 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, fontSize: "0.78rem", color: "rgba(255,255,255,0.85)" }}>
              <CheckCircle2 size={15} className="text-[#54cedc] shrink-0" />
              <span>Collaborate on boards, sprints &amp; releases</span>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, fontSize: "0.78rem", color: "rgba(255,255,255,0.85)" }}>
              <CheckCircle2 size={15} className="text-[#54cedc] shrink-0" />
              <span>Instant @mention &amp; status notifications</span>
            </Box>
          </Box>
        </Box>
        <Typography sx={{ position: "absolute", bottom: 24, fontSize: "0.68rem", color: "rgba(255,255,255,0.45)" }}>
          © 2026 Pycube · PyTicket Platform
        </Typography>
      </Box>

      <Box sx={{ flex: 1, display: "flex", overflowY: "auto", px: 3, py: 4 }}>
        <Box sx={{ m: "auto", width: "100%", maxWidth: 380 }}>
          <Box sx={{ mb: 3 }}>
            <PyTicketLogo />
          </Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Create your account</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
            Get started with PyTicket in seconds.
          </Typography>

          <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Full Name" required fullWidth size="small" value={name} onChange={(e) => setName(e.target.value)} />
            <TextField label="Work Email" type="email" required fullWidth size="small" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5 }}>
              <TextField label="Role / Title" fullWidth size="small" placeholder="Engineer" value={title} onChange={(e) => setTitle(e.target.value)} />
              <TextField label="Department" fullWidth size="small" value={department} onChange={(e) => setDepartment(e.target.value)} />
            </Box>
            <TextField label="Password" type="password" required fullWidth size="small" slotProps={{ htmlInput: { minLength: 6 } }} value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={loading}
              endIcon={loading ? <CircularProgress size={16} color="inherit" /> : <ArrowRight size={16} />}
              sx={{ mt: 0.5 }}
            >
              Create Account
            </Button>
          </Box>

          <Typography variant="caption" color="text.secondary" align="center" sx={{ display: "block", mt: 3 }}>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-[#1a6fbe] hover:underline dark:text-[#6face0]">
              Sign in
            </Link>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
