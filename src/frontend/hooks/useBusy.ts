"use client";

import React, { useCallback, useRef, useState } from "react";
import { useAppActions } from "@/frontend/store/hooks";

/**
 * Tracks in-flight actions by key so buttons can show a loader.
 * A second call with the same key is ignored while the first is running,
 * which prevents duplicates from double clicks or repeated Enter presses.
 */
export function useBusy() {
  const { toast } = useAppActions();
  const active = useRef(new Set<string>());
  const [keys, setKeys] = useState<string[]>([]);

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>) => {
      if (active.current.has(key)) return;
      active.current.add(key);
      setKeys([...active.current]);
      try {
        await action();
      } catch (err) {
        console.error(err);
        toast("Something went wrong. Check your connection and try again.", "error");
      } finally {
        active.current.delete(key);
        setKeys([...active.current]);
      }
    },
    [toast]
  );

  const submit = useCallback(
    (key: string, handler: (e: React.FormEvent) => Promise<unknown>) => (e: React.FormEvent) => {
      e.preventDefault();
      void run(key, () => handler(e));
    },
    [run]
  );

  const isBusy = useCallback((key: string) => keys.includes(key), [keys]);

  return { run, submit, isBusy };
}
