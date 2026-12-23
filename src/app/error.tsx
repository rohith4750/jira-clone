"use client";

import React, { useEffect } from "react";
import { isStaleBuildError, reloadForNewBuild } from "@/frontend/lib/stale-build";

/** Shown when a page crashes. Reloads by itself, once, if the page's files are from an old build. */
export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
    if (isStaleBuildError(error)) reloadForNewBuild();
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-base font-semibold text-ink">This page couldn&apos;t be loaded</p>
      <p className="text-sm text-ink-muted">Reload to try again.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn-primary">
        Reload page
      </button>
    </div>
  );
}
