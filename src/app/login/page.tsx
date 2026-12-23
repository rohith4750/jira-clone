"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from "@mui/material";
import { ArrowRight, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { PyTicketLogo } from "@/components/ui/Logo";
import { getErrorMessage } from "@/api/errors";
import { useAuthActions } from "@/hooks/useAuthActions";
import { useAppActions } from "@/store/hooks";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Box sx={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      }
    >
      <LoginContent />
    </Suspense>
  );
}

/** Only paths on this site, so a crafted link can't send people elsewhere after sign-in. */
function safeNextPath(next: string | null) {
  try {
    const url = new URL(next || "/", window.location.origin);
    const path = url.pathname + url.search + url.hash;
    return url.origin === window.location.origin && !path.startsWith("//") ? path : "/";
  } catch {
    return "/";
  }
}

function LoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { login } = useAuthActions();
  const { toast } = useAppActions();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { user } = await login({ email, password });
      toast(`Welcome back, ${user.name}!`);
      router.push(safeNextPath(params.get("next")));
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err, "Unable to sign in. Make sure the server and PostgreSQL database are running."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ display: "flex", height: "100dvh", overflow: "hidden", bgcolor: "background.default" }}>
      {/* Left 44%: Official Pycube DS Navy Hero Panel */}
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
            sx={{
              fontSize: "0.68rem",
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#54cedc",
              mb: 2,
            }}
          >
            PyTicket · Agile Operations Portal
          </Typography>
          <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.3, color: "#fff", mb: 2 }}>
            One workspace to plan, track, and ship every release.
          </Typography>
          <Typography sx={{ fontSize: "0.82rem", lineHeight: 1.65, color: "rgba(255,255,255,0.68)", mb: 3 }}>
            Move tickets smoothly from To Do to Done across custom workflows, spot blocked items immediately, and connect GitHub pull requests and Slack alerts directly to your sprints.
          </Typography>

          <Box sx={{ maxWidth: 300, mx: "auto", textAlign: "left", display: "flex", flexDirection: "column", gap: 1.25 }}>
            {[
              "Drag-and-drop board with custom workflows",
              "Sprints, backlog ranking & release tracking",
              "Burndown charts, velocity & workload reports",
            ].map((text) => (
              <Box key={text} sx={{ display: "flex", alignItems: "center", gap: 1.25, fontSize: "0.78rem", color: "rgba(255,255,255,0.85)" }}>
                <CheckCircle2 size={15} className="text-[#54cedc] shrink-0" />
                <span>{text}</span>
              </Box>
            ))}
          </Box>
        </Box>

        <Typography sx={{ position: "absolute", bottom: 24, fontSize: "0.68rem", color: "rgba(255,255,255,0.45)" }}>
          © 2026 Pycube · PyTicket Platform
        </Typography>
      </Box>

      {/* Right: Clean MUI Form Column */}
      <Box sx={{ flex: 1, display: "flex", overflowY: "auto", px: 3, py: 4 }}>
        <Box sx={{ m: "auto", width: "100%", maxWidth: 360 }}>
          <Box sx={{ mb: 3 }}>
            <PyTicketLogo />
          </Box>

          <Typography variant="h5" color="text.primary" sx={{ fontWeight: 700 }}>
            Sign in to PyTicket
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
            Enter your workspace email and password to continue.
          </Typography>

          <Box component="form" onSubmit={handleLogin} sx={{ display: "flex", flexDirection: "column", gap: 2.25 }}>
            {error && <Alert severity="error">{error}</Alert>}

            <TextField
              label="Email Address"
              type="email"
              required
              fullWidth
              size="small"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <TextField
              label="Password"
              type={showPassword ? "text" : "password"}
              required
              fullWidth
              size="small"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        edge="end"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Button
              type="submit"
              variant="contained"
              color="primary"
              size="large"
              fullWidth
              disabled={loading}
              endIcon={loading ? <CircularProgress size={16} color="inherit" /> : <ArrowRight size={16} />}
              sx={{ mt: 0.5 }}
            >
              Sign in
            </Button>
          </Box>

          <Typography variant="caption" color="text.secondary" align="center" sx={{ display: "block", mt: 3 }}>
            New to the team?{" "}
            <Link href="/register" className="font-semibold text-[#1a6fbe] hover:underline dark:text-[#6face0]">
              Create an account
            </Link>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
