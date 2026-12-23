"use client";

import React, { useState } from "react";
import { Modal } from "@/frontend/components/ui/Modal";
import type { ProjectDetailDTO } from "@/shared/types/api";

interface PendingMove {
  ticketKey: string;
  statusName: string;
  reason: string;
  /** Null when the user cancels */
  resolve: (comment: string | null) => void;
}

/**
 * Asks for a comment when a workflow rule requires one. Render `moveCommentDialog`,
 * and call `getMovePatch` before each status change.
 */
export function useMoveComment(project: ProjectDetailDTO | undefined) {
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [comment, setComment] = useState("");

  /** The patch to save, or null when the user cancelled the move. */
  async function getMovePatch(
    ticket: { key: string; statusId: string },
    toStatusId: string
  ): Promise<{ statusId: string; transitionComment?: string } | null> {
    const rule = project?.workflowRules.find(
      (r) =>
        r.requireComment &&
        r.toStatus.id === toStatusId &&
        (!r.fromStatus || r.fromStatus.id === ticket.statusId)
    );
    if (!rule || ticket.statusId === toStatusId) return { statusId: toStatusId };

    setComment("");
    const transitionComment = await new Promise<string | null>((resolve) =>
      setPending({ ticketKey: ticket.key, statusName: rule.toStatus.name, reason: rule.description, resolve })
    );
    return transitionComment ? { statusId: toStatusId, transitionComment } : null;
  }

  function finish(value: string | null) {
    pending?.resolve(value);
    setPending(null);
  }

  const moveCommentDialog = (
    <Modal
      open={Boolean(pending)}
      onClose={() => finish(null)}
      title={pending ? `Move ${pending.ticketKey} to ${pending.statusName}` : ""}
      description={pending?.reason || "This move needs a comment."}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (comment.trim()) finish(comment.trim());
        }}
        className="space-y-4"
      >
        <textarea
          autoFocus
          required
          rows={3}
          maxLength={2000}
          aria-label="Comment"
          className="input-field"
          placeholder="Add a comment…"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={() => finish(null)} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={!comment.trim()} className="btn-primary disabled:opacity-50">Move Ticket</button>
        </div>
      </form>
    </Modal>
  );

  return { getMovePatch, moveCommentDialog };
}
