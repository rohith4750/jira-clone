"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Loader2, Mail } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Avatar } from "@/components/ui/Badges";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { SafeUser } from "@/types";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  actor: SafeUser | null;
  ticket: { id: string; key: string; title: string } | null;
}

interface EmailItem {
  id: string;
  toEmail: string;
  subject: string;
  body: string;
  status: string;
  ticketKey: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const { setUnreadCount, openTicket, toast } = useApp();
  const [tab, setTab] = useState<"inbox" | "email">("inbox");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [emails, setEmails] = useState<EmailItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/notifications${unreadOnly ? "?unread=true" : ""}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const d = await res.json();
        setNotifications(d.notifications || []);
        setEmails(d.emails || []);
        setUnreadCount(d.unreadCount ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, setUnreadCount]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function markAllRead() {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    if (res.ok) {
      toast("All notifications marked read");
      loadData();
    }
  }

  async function openNotif(item: NotificationItem) {
    if (!item.isRead) {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
    }
    if (item.ticket) openTicket(item.ticket.key);
    loadData();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-5 lg:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Notifications Inbox</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Instant alerts when you&apos;re assigned, @mentioned, or your tickets change status or get blocked.
          </p>
        </div>
        {tab === "inbox" && (
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3 py-1.5 text-xs cursor-pointer">
              <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
              Unread only
            </label>
            <button type="button" onClick={markAllRead} className="btn-secondary py-1.5 text-xs">
              <CheckCheck size={14} /> Mark all read
            </button>
          </div>
        )}
      </div>

      <div className="inline-flex rounded-xl border border-border bg-surface-elevated p-1">
        <button
          type="button"
          onClick={() => setTab("inbox")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
            tab === "inbox" ? "bg-brand-600 text-white" : "text-ink-secondary hover:bg-surface-muted"
          )}
        >
          <Bell size={13} /> In-App ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("email")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
            tab === "email" ? "bg-brand-600 text-white" : "text-ink-secondary hover:bg-surface-muted"
          )}
        >
          <Mail size={13} /> Email Outbox ({emails.length})
        </button>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 size={22} className="animate-spin text-brand-600" />
        </div>
      ) : tab === "inbox" ? (
        <section className="card divide-y divide-border overflow-hidden">
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => openNotif(n)}
              className={cn(
                "flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-surface-muted/50",
                !n.isRead && "bg-brand-50/40 dark:bg-brand-950/20"
              )}
            >
              {n.actor ? (
                <Avatar name={n.actor.name} color={n.actor.avatarColor} size="md" />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                  <Bell size={14} />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-ink">
                    {!n.isRead && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-brand-600 align-middle" />}
                    {n.title}
                  </p>
                  <span className="shrink-0 text-[11px] text-ink-muted">{formatRelativeTime(n.createdAt)}</span>
                </div>
                <p className="text-xs text-ink-secondary line-clamp-2">{n.message}</p>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className="badge border-border bg-surface-muted text-[9px] uppercase text-ink-muted">
                    {n.type.replace(/_/g, " ")}
                  </span>
                  {n.ticket && (
                    <span className="font-mono text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                      {n.ticket.key}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))}
          {notifications.length === 0 && (
            <p className="p-10 text-center text-xs text-ink-muted">You&apos;re all caught up!</p>
          )}
        </section>
      ) : (
        <section className="card divide-y divide-border overflow-hidden">
          {emails.map((em) => (
            <div key={em.id} className="p-4 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">{em.subject}</span>
                <span className="badge border-amber-200 bg-amber-50 text-[10px] text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  {em.status}
                </span>
              </div>
              <p className="text-[11px] text-ink-muted">To: {em.toEmail}</p>
              <p className="text-ink-secondary">{em.body}</p>
              <p className="text-[10px] text-ink-muted">{formatRelativeTime(em.createdAt)}</p>
            </div>
          ))}
          {emails.length === 0 && (
            <p className="p-10 text-center text-xs text-ink-muted">
              No queued email notifications. Configure SMTP variables in <code>.env</code> for live delivery.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
