"use client";

import React, { useCallback, useContext, useRef, useState } from "react";
import { Dialog } from "@mui/material";
import { HelpCircle, Trash2 } from "lucide-react";
import { cn } from "@/shared/utils";

export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  /** More to check before deciding, such as a summary */
  details?: React.ReactNode;
  /** Says what happens, such as "Delete ticket", not "OK" */
  confirmLabel: string;
  /** "danger" is for what can't be undone */
  tone?: "primary" | "danger";
  icon?: React.ComponentType<{ size?: number }>;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = React.createContext<Confirm | null>(null);

/** Asks the user in a dialog. Resolves to false when they cancel. */
export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm needs ConfirmProvider around it");
  return confirm;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  // Kept while the dialog fades out, so its text doesn't vanish first
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const answer = useRef<((confirmed: boolean) => void) | null>(null);

  const finish = useCallback((confirmed: boolean) => {
    answer.current?.(confirmed);
    answer.current = null;
    setOpen(false);
  }, []);

  const confirm = useCallback<Confirm>((next) => {
    answer.current?.(false);
    setOptions(next);
    setOpen(true);
    return new Promise((resolve) => {
      answer.current = resolve;
    });
  }, []);

  const danger = options?.tone === "danger";
  const Icon = options?.icon ?? (danger ? Trash2 : HelpCircle);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={open}
        onClose={() => finish(false)}
        role="alertdialog"
        aria-labelledby="confirm-title"
        aria-describedby={options?.description ? "confirm-description" : undefined}
        slotProps={{ paper: { sx: { width: 460, maxWidth: "calc(100vw - 32px)", m: 2 } } }}
      >
        {options && (
          <>
            <div className="flex gap-4 overflow-y-auto p-6">
              <span className={cn("icon-tile h-11 w-11", danger ? "tone-red" : "tone-blue")}>
                <Icon size={21} />
              </span>
              <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                <h2 id="confirm-title" className="break-words text-[17px] font-bold leading-6 text-ink">{options.title}</h2>
                {options.description && (
                  <div id="confirm-description" className="break-words text-sm leading-relaxed text-ink-secondary">{options.description}</div>
                )}
                {options.details && <div className="pt-2">{options.details}</div>}
              </div>
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-border bg-surface px-6 py-4">
              {/* Enter must not delete anything by accident */}
              <button type="button" autoFocus={danger} className="btn-secondary" onClick={() => finish(false)}>Cancel</button>
              <button type="button" autoFocus={!danger} className={danger ? "btn-danger" : "btn-primary"} onClick={() => finish(true)}>
                {options.confirmLabel}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </ConfirmContext.Provider>
  );
}
