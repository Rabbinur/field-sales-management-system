"use client";

import * as React from "react";
import Link from "next/link";
import {
  useArchiveNotificationMutation,
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useMarkNotificationUnreadMutation,
} from "@/redux";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { Bell, CheckCheck, Archive, Check, RotateCcw, Settings } from "lucide-react";

export function NotificationsCenterView() {
  const [status, setStatus] = React.useState("ALL");
  const [category, setCategory] = React.useState("ALL");
  const [page, setPage] = React.useState(1);

  const { data, isLoading, error, refetch } = useGetNotificationsQuery({
    status,
    category,
    page,
    limit: 20,
  });
  const [markRead] = useMarkNotificationReadMutation();
  const [markUnread] = useMarkNotificationUnreadMutation();
  const [archiveNotif] = useArchiveNotificationMutation();
  const [markAllRead, { isLoading: markingAll }] = useMarkAllNotificationsReadMutation();

  if (isLoading) return <LoadingState message="Loading notifications..." />;
  if (error || !data?.success) {
    return <ErrorState title="Notifications Unavailable" message="Could not load notifications." onRetry={() => refetch()} />;
  }

  const notifications = data.notifications || [];
  const pagination = data.pagination;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-blue-400" />
            Notification Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {data.unreadCount} unread operational alerts and workflow updates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={markingAll || data.unreadCount === 0} onClick={() => void markAllRead()}>
            <CheckCheck className="w-4 h-4 mr-1.5" /> Mark All Read
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/settings/notifications">
              <Settings className="w-4 h-4 mr-1.5" /> Preferences
            </Link>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 bg-slate-900 border border-slate-800 p-3 rounded-xl">
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="h-9 bg-slate-950 border border-slate-800 rounded-lg px-3 text-xs text-slate-200"
        >
          <option value="ALL">Inbox (Unread + Read)</option>
          <option value="UNREAD">Unread Only</option>
          <option value="READ">Read Only</option>
          <option value="ARCHIVED">Archived</option>
        </select>
        <select
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          className="h-9 bg-slate-950 border border-slate-800 rounded-lg px-3 text-xs text-slate-200"
        >
          <option value="ALL">All Categories</option>
          <option value="ORDERS">Orders</option>
          <option value="PRE_ORDERS">Pre-Orders</option>
          <option value="CUSTOM_ORDERS">Custom Orders</option>
          <option value="RECONCILIATION">Reconciliation</option>
          <option value="TARGETS">Targets</option>
          <option value="ERP">ERP</option>
          <option value="SECURITY">Security</option>
        </select>
      </div>

      {notifications.length === 0 ? (
        <div className="p-10 text-center bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 text-sm">
          No notifications in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.notificationId}
              className={`bg-slate-900 border rounded-2xl p-4 space-y-2 ${
                n.isRead ? "border-slate-800 opacity-85" : "border-blue-500/40"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">{n.category}</Badge>
                    <span className="text-[11px] font-mono text-slate-500">{n.notificationNumber}</span>
                  </div>
                  <h3 className="font-bold text-sm text-white mt-1">{n.title}</h3>
                </div>
                <Badge variant="outline" className="text-[10px]">{n.status}</Badge>
              </div>
              <p className="text-xs text-slate-300">{n.message}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                <span>{new Date(n.createdAt).toLocaleString()}</span>
                <div className="flex items-center gap-2">
                  {n.actionUrl && (
                    <Link href={n.actionUrl} className="text-blue-400 hover:underline font-semibold">
                      {n.actionLabel || "Open"}
                    </Link>
                  )}
                  {n.status !== "ARCHIVED" && !n.isRead && (
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void markRead(n.notificationId)}>
                      <Check className="w-3 h-3 mr-1" /> Mark Read
                    </Button>
                  )}
                  {n.status !== "ARCHIVED" && n.isRead && (
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void markUnread(n.notificationId)}>
                      <RotateCcw className="w-3 h-3 mr-1" /> Unread
                    </Button>
                  )}
                  {n.status !== "ARCHIVED" && (
                    <Button size="sm" variant="ghost" className="h-7 text-[11px] text-slate-400" onClick={() => void archiveNotif(n.notificationId)}>
                      <Archive className="w-3 h-3 mr-1" /> Archive
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-xs text-slate-400">Page {page} of {pagination.totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
