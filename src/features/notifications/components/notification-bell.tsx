"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import {
  useGetNotificationsQuery,
  useGetUnreadNotificationCountQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from "@/redux";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function NotificationBell() {
  const { data: countData } = useGetUnreadNotificationCountQuery(undefined, {
    pollingInterval: 30_000,
  });
  const { data: listData } = useGetNotificationsQuery({ status: "ALL", limit: 5 });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();

  const unreadCount = countData?.unreadCount ?? listData?.unreadCount ?? 0;
  const recent = listData?.notifications || [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="relative h-8 w-8 text-slate-600 border-border"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-red-600 text-[9px] font-bold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
          <span className="text-xs font-bold">Notifications ({unreadCount} unread)</span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="text-[11px] text-blue-600 hover:underline flex items-center gap-1"
            >
              <CheckCheck className="w-3 h-3" /> Mark all read
            </button>
          )}
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-border">
          {recent.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              No notifications yet.
            </div>
          ) : (
            recent.map((n) => (
              <div
                key={n.notificationId}
                className={`p-3 text-xs space-y-1 ${n.isRead ? "opacity-75" : "bg-blue-50/40"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-foreground">{n.title}</span>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.notificationId)}
                      className="text-[10px] text-blue-600 hover:underline shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground line-clamp-2">{n.message}</p>
                <div className="text-[10px] text-muted-foreground">
                  {new Date(n.createdAt).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
        <div className="border-t border-border p-2 flex items-center justify-between text-xs">
          <Link href="/notifications" className="text-blue-600 font-semibold hover:underline px-2 py-1">
            Open Notification Center
          </Link>
          <Link href="/settings/notifications" className="text-muted-foreground hover:underline px-2 py-1">
            Preferences
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
