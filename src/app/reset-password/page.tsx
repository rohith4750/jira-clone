"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Box, Button, TextField } from "@mui/material";
import { getErrorMessage } from "@/frontend/api/errors";
import { AuthCard } from "@/frontend/components/layout/AuthCard";
import { useAuthActions } from "@/frontend/hooks/useAuthActions";

export default function ResetPasswordPage() {
  const { resetPassword } = useAuthActions();
  // Null until read. The token follows the "#", which only the browser can see.
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => setToken(window.location.hash.slice(1)), []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmation) {
      setError("The passwords don't match.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await resetPassword({ token: token ?? "", password });
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to change your password. Try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title="Choose a new password" description="This signs you out on every device.">
      {done ? (
        <Alert severity="success">Your password was changed. Sign in with the new one.</Alert>
      ) : token === "" ? (
        <Alert severity="error">
          This link is incomplete.{" "}
          <Link href="/forgot-password" className="font-semibold underline">
            Request a new one
          </Link>
        </Alert>
      ) : (
        <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", flexDirection: "column", gap: 2.25 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="New Password"
            type="password"
            required
            autoFocus
            fullWidth
            size="small"
            autoComplete="new-password"
            helperText="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            slotProps={{ htmlInput: { minLength: 6, maxLength: 100 } }}
          />
          <TextField
            label="Confirm Password"
            type="password"
            required
            fullWidth
            size="small"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading || token === null}>
            {loading ? "Saving…" : "Change password"}
          </Button>
        </Box>
      )}
    </AuthCard>
  );
}
