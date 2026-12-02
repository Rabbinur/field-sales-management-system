"use client";

import * as React from "react";
import Link from "next/link";
import { useAppSelector } from "@/store/hooks";
import { Wifi, WifiOff, RefreshCw, AlertTriangle, Clock } from "lucide-react";

export function ConnectivityBadge() {
  const { syncState, connectivity, pendingCount, conflictCount, isSyncing } = useAppSelector(
    (s) => s.offline
  );

  if (conflictCount > 0) {
    return (
      <Link
        href="/sr/sync"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
      >
        <AlertTriangle className="w-3 h-3" />
        <span>{conflictCount} Conflict{conflictCount > 1 ? "s" : ""}</span>
      </Link>
    );
  }

  if (isSyncing || syncState === "SYNCING") {
    return (
      <Link
        href="/sr/sync"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30"
      >
        <RefreshCw className="w-3 h-3 animate-spin" />
        <span>Syncing</span>
      </Link>
    );
  }

  if (connectivity === "OFFLINE" || syncState === "OFFLINE") {
    return (
      <Link
        href="/sr/sync"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-slate-800 text-amber-300 border border-amber-500/30"
      >
        <WifiOff className="w-3 h-3" />
        <span>Offline{pendingCount > 0 ? ` (${pendingCount})` : ""}</span>
      </Link>
    );
  }

  if (pendingCount > 0) {
    return (
      <Link
        href="/sr/sync"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
      >
        <Clock className="w-3 h-3" />
        <span>{pendingCount} Queued</span>
      </Link>
    );
  }

  return (
    <Link
      href="/sr/sync"
      className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
    >
      <Wifi className="w-3 h-3" />
      <span>Synced</span>
    </Link>
  );
}
