"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { MenuItem, TextField } from "@mui/material";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  GitBranch,
  Hash,
  Loader2,
  Plus,
  Send,
  Shield,
  Trash2,
  Workflow,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ProjectHeader } from "@/components/projects/ProjectHeader";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { SafeUser, WorkflowStatusDTO } from "@/types";

interface ProjectDetail {
  id: string;
  key: string;
  name: string;
  description: string;
  color: string;
  githubRepo: string | null;
  githubWebhookSecret: string | null;
  slackWebhookUrl: string | null;
  slackChannel: string | null;
  slackEnabled: boolean;
  slackEvents: string[];
  statuses: WorkflowStatusDTO[];
  workflowRules: Array<{
    id: string;
    fromStatus: WorkflowStatusDTO | null;
    toStatus: WorkflowStatusDTO;
    requiredRole: string | null;
    requireAssignee: boolean;
    requireComment: boolean;
    description: string;
  }>;
  automationRules: Array<{
    id: string;
    name: string;
    description: string;
    enabled: boolean;
    triggerEvent: string;
    conditionField: string | null;
    conditionValue: string | null;
    actionType: string;
    actionValue: string;
    executionCount: number;
    lastRunAt: string | null;
  }>;
  slackLogs: Array<{
    id: string;
    channel: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
}

export default function ProjectSettingsPage() {
  const params = useParams<{ key: string }>();
  const projectKey = String(params.key || "").toUpperCase();
  const { user, toast } = useApp();

  const [tab, setTab] = useState<"workflow" | "automations" | "integrations">("workflow");
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);

  // New status form
  const [newStatusName, setNewStatusName] = useState("");
  const [newStatusCat, setNewStatusCat] = useState<"TODO" | "IN_PROGRESS" | "DONE">("IN_PROGRESS");
  const [newStatusColor, setNewStatusColor] = useState("#0891b2");
  const [newStatusWip, setNewStatusWip] = useState("");

  // New workflow rule form
  const [ruleTo, setRuleTo] = useState("");
  const [ruleRole, setRuleRole] = useState("");
  const [ruleRequireAssignee, setRuleRequireAssignee] = useState(false);
  const [ruleRequireComment, setRuleRequireComment] = useState(false);
  const [ruleDesc, setRuleDesc] = useState("");

  // Automation form
  const [autoName, setAutoName] = useState("");
  const [autoTrigger, setAutoTrigger] = useState("STATUS_CHANGED");
  const [autoCondField, setAutoCondField] = useState("status");
  const [autoCondVal, setAutoCondVal] = useState("");
  const [autoActionType, setAutoActionType] = useState("NOTIFY_USER");
  const [autoActionVal, setAutoActionVal] = useState("");

  // Integrations form
  const [ghRepo, setGhRepo] = useState("");
  const [slackEnabled, setSlackEnabled] = useState(false);
  const [slackChannel, setSlackChannel] = useState("#pyticket-updates");
  const [slackUrl, setSlackUrl] = useState("");
  const [slackEvents, setSlackEvents] = useState<string[]>([]);

  const canManage = user?.role === "ADMIN" || user?.role === "MANAGER";

  const loadData = useCallback(async () => {
    try {
      const [pRes, uRes] = await Promise.all([
        fetch(`/api/projects/${projectKey}`, { cache: "no-store" }),
        fetch(`/api/users`, { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pd = await pRes.json();
        const p: ProjectDetail = pd.project;
        setProject(p);
        setGhRepo(p.githubRepo || "");
        setSlackEnabled(p.slackEnabled);
        setSlackChannel(p.slackChannel || "#pyticket-updates");
        setSlackUrl(p.slackWebhookUrl || "");
        setSlackEvents(p.slackEvents || []);
        setRuleTo(p.statuses[p.statuses.length - 1]?.id || "");
      }
      if (uRes.ok) {
        const ud = await uRes.json();
        setUsers(ud.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function addStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!newStatusName.trim()) return;
    const res = await fetch(`/api/projects/${projectKey}/statuses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newStatusName,
        category: newStatusCat,
        color: newStatusColor,
        wipLimit: newStatusWip ? Number(newStatusWip) : null,
      }),
    });
    if (res.ok) {
      setNewStatusName("");
      setNewStatusWip("");
      toast("Workflow status added");
      loadData();
    } else {
      const d = await res.json();
      toast(d.error || "Failed", "error");
    }
  }

  async function reorderStatus(idx: number, delta: -1 | 1) {
    if (!project) return;
    const target = idx + delta;
    if (target < 0 || target >= project.statuses.length) return;
    const copy = [...project.statuses];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await fetch(`/api/projects/${projectKey}/statuses`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: copy.map((s) => s.id) }),
    });
    loadData();
  }

  async function deleteStatus(id: string) {
    if (!confirm("Delete this status? Tickets in it will move to the first remaining status.")) return;
    const res = await fetch(`/api/projects/${projectKey}/statuses?id=${id}`, { method: "DELETE" });
    const d = await res.json();
    if (res.ok) {
      toast("Status removed");
      loadData();
    } else {
      toast(d.error || "Failed", "error");
    }
  }

  async function addWorkflowRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleTo) return;
    const res = await fetch(`/api/projects/${projectKey}/workflow-rules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toStatusId: ruleTo,
        requiredRole: ruleRole || null,
        requireAssignee: ruleRequireAssignee,
        requireComment: ruleRequireComment,
        description: ruleDesc,
      }),
    });
    if (res.ok) {
      setRuleDesc("");
      setRuleRole("");
      setRuleRequireAssignee(false);
      setRuleRequireComment(false);
      toast("Transition rule added");
      loadData();
    }
  }

  async function addAutomation(e: React.FormEvent) {
    e.preventDefault();
    if (!autoName.trim() || !autoActionVal.trim()) return;
    const res = await fetch(`/api/projects/${projectKey}/automations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: autoName,
        triggerEvent: autoTrigger,
        conditionField: autoCondVal ? autoCondField : null,
        conditionValue: autoCondVal || null,
        actionType: autoActionType,
        actionValue: autoActionVal,
      }),
    });
    if (res.ok) {
      setAutoName("");
      setAutoCondVal("");
      setAutoActionVal("");
      toast("Automation rule created!");
      loadData();
    } else {
      const d = await res.json();
      toast(d.error || "Failed", "error");
    }
  }

  async function toggleAutomation(id: string, enabled: boolean) {
    await fetch(`/api/projects/${projectKey}/automations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, enabled }),
    });
    loadData();
  }

  async function saveIntegrations(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/projects/${projectKey}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        githubRepo: ghRepo || null,
        slackEnabled,
        slackChannel,
        slackWebhookUrl: slackUrl || null,
        slackEvents,
      }),
    });
    if (res.ok) {
      toast("Integration settings saved!");
      loadData();
    } else {
      const d = await res.json();
      toast(d.error || "Failed to save", "error");
    }
  }

  async function testSlack() {
    if (!project) return;
    const res = await fetch("/api/integrations/slack/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id }),
    });
    if (res.ok) {
      toast("Test Slack message dispatched!");
      loadData();
    }
  }

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 size={24} className="animate-spin text-brand-600" />
      </div>
    );
  }
  if (!project) return <div className="p-10 text-center text-sm text-ink-muted">Project not found.</div>;

  return (
    <div className="flex flex-col min-h-full">
      <ProjectHeader
        projectKey={project.key}
        projectName={project.name}
        projectColor={project.color}
        description={project.description}
      />

      <div className="mx-auto w-full max-w-6xl space-y-6 p-5 lg:p-6">
        {/* Inner section tabs */}
        <div className="inline-flex rounded-xl border border-border bg-surface-elevated p-1 shadow-sm">
          {[
            { id: "workflow" as const, label: "Custom Workflow", icon: Workflow },
            { id: "automations" as const, label: "Automations", icon: Bot },
            { id: "integrations" as const, label: "GitHub & Slack", icon: GitBranch },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition",
                  tab === item.id
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-ink-secondary hover:bg-surface-muted hover:text-ink"
                )}
              >
                <Icon size={14} /> {item.label}
              </button>
            );
          })}
        </div>

        {/* WORKFLOW TAB */}
        {tab === "workflow" && (
          <div className="space-y-6">
            <section className="card p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-ink">Board Columns & Statuses</h2>
                <p className="text-xs text-ink-muted">
                  Customize this project&apos;s exact workflow stages, order, colors, and WIP limits. Changes update the board immediately.
                </p>
              </div>

              <div className="space-y-2">
                {project.statuses.map((s, idx) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-muted/30 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!canManage || idx === 0}
                        onClick={() => reorderStatus(idx, -1)}
                        className="rounded p-1 text-ink-muted hover:bg-surface-elevated disabled:opacity-25"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={!canManage || idx === project.statuses.length - 1}
                        onClick={() => reorderStatus(idx, 1)}
                        className="rounded p-1 text-ink-muted hover:bg-surface-elevated disabled:opacity-25"
                      >
                        <ArrowDown size={13} />
                      </button>
                    </div>
                    <span className="h-3.5 w-3.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                    <span className="font-semibold text-ink">{s.name}</span>
                    <span className="badge border-border bg-surface-elevated text-[10px] uppercase text-ink-muted">
                      {s.category}
                    </span>
                    {s.wipLimit && (
                      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                        WIP max: {s.wipLimit}
                      </span>
                    )}
                    <div className="flex-1" />
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => deleteStatus(s.id)}
                        className="rounded p-1 text-ink-muted hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {canManage && (
                <form onSubmit={addStatus} className="grid grid-cols-1 gap-2.5 border-t border-border pt-4 sm:grid-cols-12">
                  <input
                    required
                    className="input-field text-xs sm:col-span-4"
                    placeholder="New column name (e.g., Security Audit)"
                    value={newStatusName}
                    onChange={(e) => setNewStatusName(e.target.value)}
                  />
                  <TextField
                    select
                    size="small"
                    className="sm:col-span-3"
                    value={newStatusCat}
                    onChange={(e) => setNewStatusCat(e.target.value as "TODO" | "IN_PROGRESS" | "DONE")}
                  >
                    <MenuItem value="TODO">Category: To Do</MenuItem>
                    <MenuItem value="IN_PROGRESS">Category: In Progress</MenuItem>
                    <MenuItem value="DONE">Category: Done</MenuItem>
                  </TextField>
                  <input
                    type="number"
                    min={1}
                    placeholder="WIP limit"
                    className="input-field text-xs sm:col-span-2"
                    value={newStatusWip}
                    onChange={(e) => setNewStatusWip(e.target.value)}
                  />
                  <input
                    type="color"
                    value={newStatusColor}
                    onChange={(e) => setNewStatusColor(e.target.value)}
                    className="h-9 w-full cursor-pointer rounded-lg border border-border bg-surface-elevated p-1 sm:col-span-1"
                  />
                  <button type="submit" className="btn-primary text-xs sm:col-span-2">
                    <Plus size={14} /> Add
                  </button>
                </form>
              )}
            </section>

            {/* Workflow Transition Rules */}
            <section className="card p-5 space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                  <Shield size={16} className="text-brand-600" /> Transition Rules
                </h2>
                <p className="text-xs text-ink-muted">
                  Enforce guardrails when tickets move between columns on the board or inside ticket details.
                </p>
              </div>

              <div className="space-y-2">
                {project.workflowRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/30 px-3.5 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-ink">
                        Moving to <span className="text-brand-600">{rule.toStatus.name}</span>
                        {rule.requiredRole && ` · Requires ${rule.requiredRole}`}
                        {rule.requireAssignee && " · Requires Assignee"}
                        {rule.requireComment && " · Requires Comment"}
                      </p>
                      {rule.description && <p className="text-[11px] text-ink-muted">{rule.description}</p>}
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/projects/${projectKey}/workflow-rules?id=${rule.id}`, {
                            method: "DELETE",
                          });
                          loadData();
                        }}
                        className="text-ink-muted hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
                {project.workflowRules.length === 0 && (
                  <p className="text-xs text-ink-muted">No transition guardrails configured.</p>
                )}
              </div>

              {canManage && (
                <form onSubmit={addWorkflowRule} className="space-y-3 border-t border-border pt-4 text-xs">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <TextField
                      select
                      size="small"
                      fullWidth
                      value={ruleTo}
                      onChange={(e) => setRuleTo(e.target.value)}
                    >
                      {project.statuses.map((s) => (
                        <MenuItem key={s.id} value={s.id}>
                          Target: {s.name}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      select
                      size="small"
                      fullWidth
                      value={ruleRole}
                      onChange={(e) => setRuleRole(e.target.value)}
                      slotProps={{ select: { displayEmpty: true } }}
                    >
                      <MenuItem value="">Any role</MenuItem>
                      <MenuItem value="MANAGER">Require Manager+</MenuItem>
                      <MenuItem value="ADMIN">Require Admin</MenuItem>
                    </TextField>
                    <input
                      className="input-field text-xs"
                      placeholder="Rule explanation shown on block"
                      value={ruleDesc}
                      onChange={(e) => setRuleDesc(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ruleRequireAssignee}
                          onChange={(e) => setRuleRequireAssignee(e.target.checked)}
                        />
                        Require assignee
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ruleRequireComment}
                          onChange={(e) => setRuleRequireComment(e.target.checked)}
                        />
                        Require comment
                      </label>
                    </div>
                    <button type="submit" className="btn-primary py-1.5 text-xs">
                      <Plus size={13} /> Add Rule
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        {/* AUTOMATIONS TAB */}
        {tab === "automations" && (
          <div className="space-y-6">
            <section className="card p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-ink">Automation Rules</h2>
                <p className="text-xs text-ink-muted">
                  Eliminate repetitive busywork with trigger → condition → action rules executed live on every ticket event.
                </p>
              </div>

              <div className="space-y-2.5">
                {project.automationRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/30 p-3.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink">{rule.name}</span>
                        <span className="badge border-brand-200 bg-brand-50 text-[10px] text-brand-700 dark:border-brand-800 dark:bg-brand-950/60 dark:text-brand-300">
                          {rule.triggerEvent}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        {rule.conditionField ? `If ${rule.conditionField} = ${rule.conditionValue} → ` : "Always → "}
                        <span className="font-medium text-ink-secondary">{rule.actionType}</span>
                        {" · "}Ran <strong className="text-ink">{rule.executionCount}</strong> times
                        {rule.lastRunAt ? ` (last ${formatRelativeTime(rule.lastRunAt)})` : ""}
                      </p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleAutomation(rule.id, !rule.enabled)}
                          className={cn(
                            "rounded-full px-3 py-1 text-[11px] font-semibold transition",
                            rule.enabled
                              ? "bg-emerald-600 text-white"
                              : "bg-surface-muted text-ink-muted"
                          )}
                        >
                          {rule.enabled ? "Enabled" : "Paused"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/projects/${projectKey}/automations?id=${rule.id}`, {
                              method: "DELETE",
                            });
                            loadData();
                          }}
                          className="rounded p-1 text-ink-muted hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {canManage && (
                <form onSubmit={addAutomation} className="space-y-3 border-t border-border pt-4 text-xs">
                  <p className="font-semibold text-ink">Create New Rule</p>
                  <input
                    required
                    className="input-field text-xs"
                    placeholder="Rule name (e.g., Alert Slack when bug is Critical)"
                    value={autoName}
                    onChange={(e) => setAutoName(e.target.value)}
                  />
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                    <TextField
                      select
                      size="small"
                      fullWidth
                      value={autoTrigger}
                      onChange={(e) => setAutoTrigger(e.target.value)}
                    >
                      <MenuItem value="TICKET_CREATED">When: Ticket Created</MenuItem>
                      <MenuItem value="STATUS_CHANGED">When: Status Changed</MenuItem>
                      <MenuItem value="PRIORITY_CHANGED">When: Priority Changed</MenuItem>
                      <MenuItem value="SUBTASK_COMPLETED">When: Subtask Completed</MenuItem>
                      <MenuItem value="COMMENT_ADDED">When: Comment Added</MenuItem>
                    </TextField>
                    <TextField
                      select
                      size="small"
                      fullWidth
                      value={autoCondField}
                      onChange={(e) => setAutoCondField(e.target.value)}
                    >
                      <MenuItem value="status">If status equals</MenuItem>
                      <MenuItem value="priority">If priority equals</MenuItem>
                      <MenuItem value="type">If type equals</MenuItem>
                    </TextField>
                    <input
                      className="input-field text-xs"
                      placeholder="Condition value (optional)"
                      value={autoCondVal}
                      onChange={(e) => setAutoCondVal(e.target.value)}
                    />
                    <TextField
                      select
                      size="small"
                      fullWidth
                      value={autoActionType}
                      onChange={(e) => setAutoActionType(e.target.value)}
                    >
                      <MenuItem value="NOTIFY_USER">Then: Notify User</MenuItem>
                      <MenuItem value="POST_SLACK">Then: Post to Slack</MenuItem>
                      <MenuItem value="ASSIGN_USER">Then: Assign User</MenuItem>
                      <MenuItem value="SET_PRIORITY">Then: Set Priority</MenuItem>
                      <MenuItem value="MOVE_PARENT_TO_STATUS">Then: Move Parent Status</MenuItem>
                    </TextField>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {autoActionType === "NOTIFY_USER" || autoActionType === "ASSIGN_USER" ? (
                      <TextField
                        select
                        required
                        size="small"
                        className="flex-1"
                        value={autoActionVal}
                        onChange={(e) => setAutoActionVal(e.target.value)}
                        slotProps={{ select: { displayEmpty: true } }}
                      >
                        <MenuItem value="">Select user…</MenuItem>
                        {users.map((u) => (
                          <MenuItem key={u.id} value={u.id}>
                            {u.name}
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : (
                      <input
                        required
                        className="input-field flex-1 text-xs"
                        placeholder={
                          autoActionType === "SET_PRIORITY"
                            ? "CRITICAL | HIGH | MEDIUM | LOW"
                            : autoActionType === "MOVE_PARENT_TO_STATUS"
                            ? "Target status name (e.g., In Review)"
                            : "Slack message text…"
                        }
                        value={autoActionVal}
                        onChange={(e) => setAutoActionVal(e.target.value)}
                      />
                    )}
                    <button type="submit" className="btn-primary text-xs">
                      <Plus size={14} /> Add Rule
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}

        {/* INTEGRATIONS TAB */}
        {tab === "integrations" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form onSubmit={saveIntegrations} className="lg:col-span-7 space-y-5">
              {/* GitHub Card */}
              <section className="card p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <GitBranch size={17} className="text-ink" />
                  <h2 className="text-base font-bold text-ink">GitHub Connection</h2>
                </div>
                <p className="text-xs text-ink-muted">
                  Commits and PRs mentioning keys like <code className="kbd">{project.key}-12</code> automatically attach to tickets.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">Repository</label>
                  <input
                    className="input-field font-mono text-xs"
                    placeholder="pycube/pyticket-core"
                    value={ghRepo}
                    onChange={(e) => setGhRepo(e.target.value)}
                    disabled={!canManage}
                  />
                </div>
                <div className="rounded-lg border border-border bg-surface-muted/50 p-3 text-[11px] space-y-1">
                  <p className="font-semibold text-ink-secondary">Webhook Endpoint</p>
                  <code className="block break-all font-mono text-brand-600 dark:text-brand-400">
                    POST /api/integrations/github/webhook
                  </code>
                  <p className="text-ink-muted">Subscribe to <code>push</code> and <code>pull_request</code> events.</p>
                </div>
              </section>

              {/* Slack Card */}
              <section className="card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Hash size={17} className="text-emerald-600" />
                    <h2 className="text-base font-bold text-ink">Slack Notifications</h2>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slackEnabled}
                      disabled={!canManage}
                      onChange={(e) => setSlackEnabled(e.target.checked)}
                    />
                    Enabled
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">Channel</label>
                    <input
                      className="input-field font-mono text-xs"
                      value={slackChannel}
                      onChange={(e) => setSlackChannel(e.target.value)}
                      disabled={!canManage}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">Webhook URL (optional)</label>
                    <input
                      className="input-field text-xs"
                      placeholder="https://hooks.slack.com/services/..."
                      value={slackUrl}
                      onChange={(e) => setSlackUrl(e.target.value)}
                      disabled={!canManage}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-xs pt-1">
                  {["TICKET_CREATED", "STATUS_CHANGED", "BLOCKED", "RELEASED"].map((ev) => {
                    const checked = slackEvents.includes(ev);
                    return (
                      <label key={ev} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canManage}
                          checked={checked}
                          onChange={() =>
                            setSlackEvents((curr) =>
                              checked ? curr.filter((x) => x !== ev) : [...curr, ev]
                            )
                          }
                        />
                        {ev.replace(/_/g, " ")}
                      </label>
                    );
                  })}
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 pt-2">
                    <button type="submit" className="btn-primary text-xs">
                      Save Settings
                    </button>
                    <button type="button" onClick={testSlack} className="btn-secondary text-xs">
                      <Send size={13} /> Send Test Alert
                    </button>
                  </div>
                )}
              </section>
            </form>

            {/* Live Slack Delivery Log */}
            <aside className="lg:col-span-5">
              <section className="card overflow-hidden">
                <div className="border-b border-border px-4 py-3">
                  <h3 className="text-sm font-semibold text-ink">Slack Activity Log</h3>
                  <p className="text-[11px] text-ink-muted">Recent alerts dispatched for {project.key}</p>
                </div>
                <div className="divide-y divide-border max-h-[460px] overflow-y-auto">
                  {project.slackLogs.map((log) => (
                    <div key={log.id} className="px-4 py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {log.channel}
                        </span>
                        <span className="badge border-border bg-surface-muted text-[9px] uppercase text-ink-muted">
                          {log.status}
                        </span>
                      </div>
                      <p className="text-ink-secondary leading-relaxed">{log.message}</p>
                      <p className="text-[10px] text-ink-muted">{formatRelativeTime(log.createdAt)}</p>
                    </div>
                  ))}
                  {project.slackLogs.length === 0 && (
                    <p className="p-6 text-center text-xs text-ink-muted">No Slack messages sent yet.</p>
                  )}
                </div>
              </section>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
