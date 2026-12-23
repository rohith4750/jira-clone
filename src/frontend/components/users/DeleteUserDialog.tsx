"use client";

import React, { useState } from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import { getErrorMessage } from "@/frontend/api/errors";
import { useUpdateUserMutation, workspaceApi } from "@/frontend/api/services/workspace-api";
import { Modal } from "@/frontend/components/ui/Modal";
import { useAppActions, useAppDispatch } from "@/frontend/store/hooks";
import type { SafeUser } from "@/shared/types";

/**
 * Confirms a permanent delete. The server refuses it for anyone with history,
 * and the dialog then offers to deactivate the account instead.
 */
export function DeleteUserDialog({ user, onClose }: { user: SafeUser; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const { toast } = useAppActions();
  const [updateUser] = useUpdateUserMutation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hasHistory, setHasHistory] = useState(false);

  async function handleDelete() {
    setBusy(true);
    setError("");
    try {
      // `track: false`: the error shows in this dialog, not as a toast
      await dispatch(workspaceApi.endpoints.deleteUser.initiate(user.id, { track: false })).unwrap();
      toast(`Deleted ${user.name}`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Could not delete user"));
      setHasHistory((err as { status?: unknown }).status === 409);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivate() {
    setBusy(true);
    const result = await updateUser({ id: user.id, isActive: false });
    setBusy(false);
    if (result.error) return;
    toast(`${user.name} deactivated`);
    onClose();
  }

  const spinner = busy ? <CircularProgress size={14} color="inherit" /> : null;

  return (
    <Modal open onClose={onClose} title={`Delete ${user.name}?`} size="sm">
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {error ? (
          <Alert severity={hasHistory ? "warning" : "error"}>{error}</Alert>
        ) : (
          <Typography variant="body2">
            This permanently removes <strong>{user.email}</strong> and unassigns their tickets. It can&apos;t be undone.
          </Typography>
        )}
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
          <Button variant="outlined" onClick={onClose}>
            {hasHistory && !user.isActive ? "Close" : "Cancel"}
          </Button>
          {!hasHistory && (
            <Button variant="contained" color="error" disabled={busy} startIcon={spinner} onClick={handleDelete}>
              Delete
            </Button>
          )}
          {hasHistory && user.isActive && (
            <Button variant="contained" disabled={busy} startIcon={spinner} onClick={handleDeactivate}>
              Deactivate instead
            </Button>
          )}
        </Box>
      </Box>
    </Modal>
  );
}
