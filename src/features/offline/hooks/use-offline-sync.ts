"use client";

import * as React from "react";
import type { OfflineDatabase } from "@/lib/offline/database/rxdb-client";
import type { SyncRunSummary } from "@/lib/offline/sync/sync-engine";

export interface OfflineUserContext {
  id: string;
  name: string;
  email: string;
  role: string;
  dealershipId?: string;
  businessId?: string;
}

export interface OfflineSyncContextValue {
  db: OfflineDatabase | null;
  user: OfflineUserContext;
  businessId: string;
  isReady: boolean;
  initError: string | null;
  triggerSync: () => Promise<SyncRunSummary | null>;
  refreshCounts: () => Promise<void>;
}

export const OfflineSyncContext = React.createContext<OfflineSyncContextValue | null>(null);

export function useOfflineSync(): OfflineSyncContextValue {
  const ctx = React.useContext(OfflineSyncContext);
  if (!ctx) {
    throw new Error("useOfflineSync must be used within an OfflineProvider.");
  }
  return ctx;
}
