"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2, Mail } from "lucide-react";
import { useGetInboxQuery, useMarkNotificationsReadMutation } from "@/frontend/api/services/workspace-api";
import { useLivePolling } from "@/frontend/hooks/useLivePolling";
import { useAppActions } from "@/frontend/store/hooks";
import { Avatar } from "@/frontend/components/ui/Badges";
import { cn, formatRelativeTime } from "@/shared/utils";
import type { NotificationItem } from "@/shared/types/api";

export default function NotificationsPage() {
  const router = useRouter();
  const { openTicket, toast } = useAppActions();
  const [tab, setTab] = useState<"inbox" | "email">("inbox");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { currentData: inbox, isFetching } = useGetInboxQuery({ unreadOnly }, useLivePolling());
  const [markRead] = useMarkNotificationsReadMutation();
  const notifications = inbox?.notifications ?? [];
  const emails = inbox?.emails ?? [];
  const loading = isFetching && !inbox;

  async function markAllRead() {
    const { error } = await markRead({ markAll: true });
    if (!error) toast("All notifications marked read");
  }

  function openNotif(item: NotificationItem) {
    if (!item.isRead) void markRead({ id: item.id });
    if (item.ticket) openTicket(item.ticket.key);
    else if (item.link) router.push(item.link);
  }

  return (
    <div className="page-body">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Notifications Inbox</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Instant alerts when you&apos;re assigned, @mentioned, or your tickets change status or get blocked.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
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
                "flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-surface-muted/50",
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
            <div key={em.id} className="space-y-1 px-4 py-2.5 text-xs">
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
              No email notifications yet. An admin can turn on delivery by setting the SMTP variables in <code>.env</code>.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
