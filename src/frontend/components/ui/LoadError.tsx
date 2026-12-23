"use client";

import React from "react";
import { Alert, Button } from "@mui/material";
import { baseApi, TAG_TYPES } from "@/frontend/api/base-api";
import { getErrorMessage, isNotFound } from "@/frontend/api/errors";
import { useAppDispatch, useAppSelector } from "@/frontend/store/hooks";
import type { RootState } from "@/frontend/store/store";

/** True while a query on screen has failed. A 401 redirects and a 404 has its own message. */
function selectHasLoadError({ api }: RootState): boolean {
  return Object.entries(api.queries).some(([key, query]) => {
    if (query?.status !== "rejected") return false;
    const status = (query.error as { status?: unknown } | undefined)?.status;
    const onScreen = Object.keys(api.subscriptions[key] ?? {}).length > 0;
    return onScreen && status !== 401 && status !== 404;
  });
}

/** One banner for every failed load, so an error is never mistaken for "no data". */
export function LoadErrorBanner() {
  const dispatch = useAppDispatch();
  const hasError = useAppSelector(selectHasLoadError);
  if (!hasError) return null;
  return (
    <Alert
      severity="warning"
      square
      action={
        <Button color="inherit" size="small" onClick={() => dispatch(baseApi.util.invalidateTags([...TAG_TYPES]))}>
          Retry
        </Button>
      }
    >
      Some data couldn&apos;t be loaded, so this page may be incomplete or out of date.
    </Alert>
  );
}

/** Shown in place of a record: it doesn't exist, or it failed to load. */
export function MissingRecord({ what, error }: { what: string; error: unknown }) {
  return (
    <div className="p-10 text-center text-sm text-ink-muted">
      {!error || isNotFound(error) ? `${what} not found.` : getErrorMessage(error, `${what} couldn't be loaded.`)}
    </div>
  );
}
