"use client";

import React, { useState } from "react";
import { Check, Copy, Upload } from "lucide-react";
import { useRepo } from "@/frontend/components/repo/RepoParts";
import { Modal } from "@/frontend/components/ui/Modal";
import { useAppActions } from "@/frontend/store/hooks";

export function CommandBlock({ label, children }: { label: string; children: string }) {
  const { toast } = useAppActions();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Your browser didn't allow copying. Select the text instead.", "error");
    }
  };
  return (
    <div className="flex items-start gap-2 rounded-lg bg-surface-muted p-3 text-left">
      <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-5 text-ink">{children}</pre>
      <button type="button" aria-label={`Copy: ${label}`} title="Copy" onClick={copy} className="shrink-0 rounded p-1 text-ink-muted hover:text-ink">
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  );
}

/** Explains how code gets here. Only Git on someone's computer can push their files. */
export function PushGuideButton({ className = "btn-secondary" }: { className?: string }) {
  const repo = useRepo();
  const [open, setOpen] = useState(false);
  const steps = [
    { label: "Start a branch from the latest code", commands: `git switch ${repo.defaultBranch}\ngit pull\ngit switch -c feature/${repo.projectKey.toLowerCase()}-12-short-name` },
    { label: "Change your files, then save them as a commit", commands: `git add .\ngit commit -m "What you changed"` },
    { label: "Push the branch", commands: "git push -u origin HEAD" },
  ];
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Upload size={14} /> How to push code</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Push your code" description="Run these on your computer, in the project's folder.">
        <ol className="space-y-4">
          {steps.map((step, i) => (
            <li key={step.label} className="space-y-1.5">
              <p className="text-[13px] font-semibold text-ink">{i + 1}. {step.label}</p>
              <CommandBlock label={step.label}>{step.commands}</CommandBlock>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[13px] text-ink-secondary">The branch then appears under Pull requests by itself, with a button to create its pull request.</p>
        <details className="mt-3 text-[13px] text-ink-secondary">
          <summary className="cursor-pointer font-medium">I don&apos;t have the code on my computer yet</summary>
          <div className="mt-2"><CommandBlock label="Get the code">{`git clone ${repo.url}.git`}</CommandBlock></div>
        </details>
      </Modal>
    </>
  );
}
