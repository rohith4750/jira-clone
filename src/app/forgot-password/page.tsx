"use client";

import React, { useState } from "react";
import { Alert, Box, Button, TextField } from "@mui/material";
import { getErrorMessage } from "@/frontend/api/errors";
import { AuthCard } from "@/frontend/components/layout/AuthCard";
import { useAuthActions } from "@/frontend/hooks/useAuthActions";

export default function ForgotPasswordPage() {
  const { forgotPassword } = useAuthActions();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await forgotPassword({ email });
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to send the email. Try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title="Reset your password" description="Enter your account email and we'll send you a reset link.">
      {sent ? (
        <Alert severity="success">
          If {email} has an account, a reset link is on its way. It works once and expires in an hour.
        </Alert>
      ) : (
        <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", flexDirection: "column", gap: 2.25 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Email Address"
            type="email"
            required
            autoFocus
            fullWidth
            size="small"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading}>
            {loading ? "Sending…" : "Send reset link"}
          </Button>
        </Box>
      )}
    </AuthCard>
  );
}
