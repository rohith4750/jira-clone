"use client";

import React, { useEffect, useState } from "react";
import { Clock, Trash2 } from "lucide-react";
import { useAddWorklogMutation, useDeleteWorklogMutation, useGetWorklogsQuery } from "@/frontend/api/services/tickets-api";
import { useConfirm } from "@/frontend/components/ui/ConfirmDialog";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { useBusy } from "@/frontend/hooks/useBusy";
import { parseDuration } from "@/frontend/lib/duration";
import { formatDuration } from "@/shared/sla";
import { cn } from "@/shared/utils";
import { useAppActions, useCurrentUser } from "@/frontend/store/hooks";

/** Original estimate, time logged and time remaining, with the list of time logs. */
export function TimeTracking({
  ticketKey,
  estimate,
  canEdit,
  canManage,
  onEstimateChange,
}: {
  ticketKey: string;
  estimate: number | null;
  canEdit: boolean;
  canManage: boolean;
  onEstimateChange: (minutes: number | null) => Promise<unknown>;
}) {
  const { user } = useCurrentUser();
  const { toast } = useAppActions();
  const confirm = useConfirm();
  const { run, submit, isBusy } = useBusy();
  const { currentData } = useGetWorklogsQuery(ticketKey);
  const [addWorklog] = useAddWorklogMutation();
  const [deleteWorklog] = useDeleteWorklogMutation();
  const workLogs = currentData?.workLogs ?? [];
  const logged = currentData?.totalMinutes ?? 0;

  const savedEstimate = estimate === null ? "" : formatDuration(estimate);
  const [estimateDraft, setEstimateDraft] = useState(savedEstimate);
  useEffect(() => setEstimateDraft(savedEstimate), [savedEstimate]);
  const [timeSpent, setTimeSpent] = useState("");
  const [note, setNote] = useState("");

  async function saveEstimate() {
    if (estimateDraft.trim() === savedEstimate) return;
    const minutes = estimateDraft.trim() ? parseDuration(estimateDraft) : null;
    if (estimateDraft.trim() && minutes === null) {
      toast("Enter an estimate such as 4h, 1h 30m or 45m", "error");
      setEstimateDraft(savedEstimate);
      return;
    }
    // Shows the saved value again if the change was refused or came to the same time
    if (minutes === estimate || !(await onEstimateChange(minutes))) setEstimateDraft(savedEstimate);
  }

  async function logWork() {
    const minutes = parseDuration(timeSpent);
    if (!minutes) {
      toast("Enter the time spent, such as 2h, 1h 30m or 45m", "error");
      return;
    }
    const { error } = await addWorklog({ key: ticketKey, minutes, description: note });
    if (error) return;
    setTimeSpent("");
    setNote("");
    toast(`Logged ${formatDuration(minutes)} on ${ticketKey}`);
  }

  async function removeLog(id: string) {
    if (!(await confirm({ title: "Delete this time log?", description: "Its time is taken off the total for this ticket.", confirmLabel: "Delete time log", tone: "danger" }))) return;
    const { error } = await deleteWorklog({ key: ticketKey, id });
    if (!error) toast("Time log deleted");
  }

  const over = estimate !== null && logged > estimate;
  const progress = estimate ? Math.min(100, Math.round((logged / estimate) * 100)) : 0;

  return (
    <div className="border-t border-border pt-3 space-y-2.5">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
        <Clock size={12} /> Time Tracking
      </span>

      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <label className="space-y-1">
          <span className="block text-ink-muted">Estimate</span>
          <input
            className="input-field w-full px-2 py-1 font-mono text-xs"
            placeholder="e.g. 4h"
            disabled={!canEdit}
            value={estimateDraft}
            onChange={(e) => setEstimateDraft(e.target.value)}
            onBlur={saveEstimate}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </label>
        <div className="space-y-1">
          <span className="block text-ink-muted">Logged</span>
          <span className="block py-1 font-mono text-xs font-bold text-[#1a6fbe] dark:text-[#6face0]">
            {formatDuration(logged)}
          </span>
        </div>
        <div className="space-y-1">
          <span className="block text-ink-muted">{over ? "Over by" : "Remaining"}</span>
          <span className={cn("block py-1 font-mono text-xs font-bold", over ? "text-red-600 dark:text-red-400" : "text-ink")}>
            {estimate === null ? "—" : formatDuration(Math.abs(estimate - logged))}
          </span>
        </div>
      </div>

      {estimate !== null && estimate > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
          <div className={cn("h-full rounded-full", over ? "bg-red-500" : "bg-[#1a6fbe]")} style={{ width: `${progress}%` }} />
        </div>
      )}

      {canEdit && (
        <form onSubmit={submit("worklog", logWork)} className="flex items-center gap-1.5">
          <input
            aria-label="Time spent"
            placeholder="1h 30m"
            className="input-field w-20 text-xs font-mono"
            value={timeSpent}
            onChange={(e) => setTimeSpent(e.target.value)}
          />
          <input
            aria-label="Work description"
            placeholder="What did you work on?"
            className="input-field min-w-0 flex-1 text-xs"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <LoadingButton type="submit" loading={isBusy("worklog")} className="btn-secondary px-2.5 text-xs">
            Log
          </LoadingButton>
        </form>
      )}

      {workLogs.length > 0 && (
        <div className="max-h-28 space-y-1.5 overflow-y-auto pr-1">
          {workLogs.map((log) => (
            <div key={log.id} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="min-w-0 flex-1 truncate text-ink-secondary">
                <strong className="text-ink">{log.userName.split(" ")[0]}</strong>
                {log.description ? `: ${log.description}` : ""}
              </span>
              <span className="shrink-0 font-mono font-semibold text-ink-muted">{formatDuration(log.minutes)}</span>
              {canEdit && (canManage || log.userId === user?.id) && (
                <LoadingButton
                  loading={isBusy(`log-${log.id}`)}
                  icon={<Trash2 size={11} />}
                  aria-label="Delete time log"
                  onClick={() => run(`log-${log.id}`, () => removeLog(log.id))}
                  className="shrink-0 rounded p-0.5 text-ink-muted hover:text-red-600"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
