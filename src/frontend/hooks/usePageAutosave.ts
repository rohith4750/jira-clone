"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "@/frontend/api/errors";
import { pagesApi } from "@/frontend/api/services/pages-api";
import { useAppActions, useAppDispatch } from "@/frontend/store/hooks";
import type { PageContent, PageDTO } from "@/shared/types/api";

const SAVE_DELAY_MS = 1200;
const RETRY_DELAY_MS = 10_000;
const LOST_CHANGES = "Your last changes to that page weren't saved.";

interface Draft {
  title?: string;
  content?: PageContent;
}

/** Pages deleted in this tab. Their unsaved edits have nowhere to go. */
const deletedPages = new Set<string>();

/** Forgets unsaved edits to a page that was deleted, from the editor or from the page list. */
export const forgetEdits = (pageId: string) => void deletedPages.add(pageId);

export type SaveStatus = "saved" | "saving" | "failed" | "conflict";

/**
 * Saves a page shortly after each edit, one save at a time. If someone else saved
 * first, it stops and keeps the draft until the user picks a version.
 */
export function usePageAutosave({
  page,
  projectKey,
  onReplace,
}: {
  page: PageDTO;
  projectKey: string;
  /** Show this newer version; the user has no unsaved edits */
  onReplace: (page: PageDTO) => void;
}) {
  const dispatch = useAppDispatch();
  const { toast } = useAppActions();
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState("");

  const { id } = page;
  const version = useRef(page.version);
  const draft = useRef<Draft | null>(null);
  /** The whole page as this editor shows it */
  const shown = useRef<Required<Draft>>({ title: page.title, content: page.content });
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const inConflict = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (inFlight.current || inConflict.current || !draft.current || deletedPages.has(id)) return;

    const changes = draft.current;
    draft.current = null;
    inFlight.current = true;
    const result = await dispatch(
      pagesApi.endpoints.savePage.initiate({ id, projectKey, version: version.current, ...changes }, { track: false })
    );
    inFlight.current = false;

    if (result.data) {
      version.current = result.data.version;
      if (draft.current) timer.current = setTimeout(flush, SAVE_DELAY_MS);
      else setStatus("saved");
      return;
    }

    if (deletedPages.has(id)) return;
    // Keep the edits, under any made since
    draft.current = { ...changes, ...(draft.current as Draft | null) };
    const httpStatus = "status" in result.error ? result.error.status : undefined;
    // An answer about the content or version. Sending the same thing again can't help.
    const refused = typeof httpStatus === "number" && httpStatus < 500;
    if (refused && !mounted.current) {
      toast(LOST_CHANGES, "error");
      return;
    }
    if (httpStatus === 409) {
      inConflict.current = true;
      setStatus("conflict");
      return;
    }
    setError(getErrorMessage(result.error, "Check your connection."));
    setStatus("failed");
    if (!refused) timer.current = setTimeout(flush, RETRY_DELAY_MS);
  }, [dispatch, id, projectKey, toast]);

  const edit = useCallback(
    (changes: Draft) => {
      draft.current = { ...draft.current, ...changes };
      shown.current = { ...shown.current, ...changes };
      if (inConflict.current) return;
      setStatus("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush]
  );

  const resolveConflict = useCallback(
    async (keep: "mine" | "theirs") => {
      const { data: latest, isSuccess } = await dispatch(
        pagesApi.endpoints.getPage.initiate(id, { forceRefetch: true, subscribe: false })
      );
      // After a failure `data` is an old copy, and showing it would drop the draft for nothing
      if (!latest || !isSuccess) return;
      version.current = latest.version;
      inConflict.current = false;
      if (keep === "theirs") {
        draft.current = null;
        shown.current = { title: latest.title, content: latest.content };
        setStatus("saved");
        onReplace(latest);
      } else {
        // All of it, or the parts not edited here would differ from what is on screen
        draft.current = shown.current;
        setStatus("saving");
        await flush();
      }
    },
    [dispatch, flush, id, onReplace]
  );

  // Someone else's save arrived, and there is nothing here to lose
  useEffect(() => {
    if (page.version <= version.current || draft.current || inFlight.current || inConflict.current) return;
    version.current = page.version;
    shown.current = { title: page.title, content: page.content };
    onReplace(page);
  }, [page, onReplace]);

  useEffect(() => {
    mounted.current = true;
    const warn = (e: BeforeUnloadEvent) => {
      if (draft.current || inFlight.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      mounted.current = false;
      if (inConflict.current && draft.current && !deletedPages.has(id)) toast(LOST_CHANGES, "error");
      else void flush();
    };
  }, [flush, id, toast]);

  return { status, error, edit, resolveConflict };
}
