"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { GitBranchPlus } from "lucide-react";
import { useCreateBranchMutation } from "@/frontend/api/services/repo-api";
import { BranchSelect, useRepo } from "@/frontend/components/repo/RepoParts";
import { LoadingButton } from "@/frontend/components/ui/LoadingButton";
import { Modal } from "@/frontend/components/ui/Modal";
import { useBusy } from "@/frontend/hooks/useBusy";
import { isBranchName } from "@/shared/repos";

/** Creates a branch, then shows its files. Hidden from people who may not. */
export function NewBranchButton({ from }: { from: string }) {
  const repo = useRepo();
  const router = useRouter();
  const [createBranch] = useCreateBranchMutation();
  const { submit, isBusy } = useBusy();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [start, setStart] = useState(from);

  if (!repo.canReview || repo.branches.length === 0) return null;

  const isTaken = repo.branches.some((b) => b.name === name);
  const problem = isTaken ? "There is already a branch with this name." : name && !isBranchName(name) ? "That isn't a valid branch name yet." : null;

  const handleCreate = async () => {
    const { data: created } = await createBranch({ key: repo.projectKey, name, from: start });
    if (!created) return;
    setOpen(false);
    router.push(`/repos/${repo.projectKey}?${new URLSearchParams({ ref: created.name })}`);
  };

  return (
    <>
      <button
        type="button"
        className="btn-secondary text-xs"
        onClick={() => {
          setName("");
          setStart(repo.branches.some((b) => b.name === from) ? from : repo.defaultBranch);
          setOpen(true);
        }}
      >
        <GitBranchPlus size={14} /> New branch
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="New branch" description={`Created on GitHub in ${repo.name}.`}>
        <form onSubmit={submit("branch", handleCreate)} className="space-y-4">
          <div>
            <label htmlFor="branch-name" className="mb-1 block text-xs font-medium text-ink-secondary">Name</label>
            <input
              id="branch-name"
              required
              autoFocus
              autoComplete="off"
              maxLength={200}
              placeholder={`feature/${repo.projectKey.toLowerCase()}-12-login`}
              aria-describedby="branch-name-hint"
              className="input-field font-mono"
              value={name}
              // Names can't have spaces
              onChange={(e) => setName(e.target.value.replace(/\s+/g, "-"))}
            />
            <p id="branch-name-hint" className="mt-1 text-xs text-ink-secondary">
              {problem ?? `Put a ticket's key in the name, such as ${repo.projectKey}-12, to link its pull request to that ticket.`}
            </p>
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium text-ink-secondary">Start from</span>
            <BranchSelect label="Start from" value={start} onChange={setStart} />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <LoadingButton type="submit" loading={isBusy("branch")} disabled={!name || Boolean(problem)} className="btn-primary">Create Branch</LoadingButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
