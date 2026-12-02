import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ConnectivityStatus, SyncEngineState } from "@/types/offline";

export interface OfflineUiState {
  dbReady: boolean;
  activeUserId: string | null;
  connectivity: ConnectivityStatus;
  syncState: SyncEngineState;
  isSyncing: boolean;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
}

const initialState: OfflineUiState = {
  dbReady: false,
  activeUserId: null,
  connectivity: "ONLINE",
  syncState: "ONLINE",
  isSyncing: false,
  pendingCount: 0,
  conflictCount: 0,
  failedCount: 0,
  lastSyncAt: null,
  lastError: null,
};

const offlineSlice = createSlice({
  name: "offline",
  initialState,
  reducers: {
    setOfflineDbReady: (state, action: PayloadAction<{ userId: string | null; ready: boolean }>) => {
      state.activeUserId = action.payload.userId;
      state.dbReady = action.payload.ready;
    },
    setConnectivityStatus: (state, action: PayloadAction<ConnectivityStatus>) => {
      state.connectivity = action.payload;
      if (action.payload === "OFFLINE" && !state.isSyncing) {
        state.syncState = state.conflictCount > 0 ? "CONFLICTS_PENDING" : "OFFLINE";
      }
    },
    setSyncing: (state, action: PayloadAction<boolean>) => {
      state.isSyncing = action.payload;
      if (action.payload) {
        state.syncState = "SYNCING";
      }
    },
    applySyncSummaryState: (
      state,
      action: PayloadAction<{
        syncState: SyncEngineState;
        connectivity: ConnectivityStatus;
        pendingCount: number;
        conflictCount: number;
        failedCount: number;
        lastSyncAt: string | null;
        errorMessage?: string | null;
      }>
    ) => {
      state.syncState = action.payload.syncState;
      state.connectivity = action.payload.connectivity;
      state.pendingCount = action.payload.pendingCount;
      state.conflictCount = action.payload.conflictCount;
      state.failedCount = action.payload.failedCount;
      state.lastSyncAt = action.payload.lastSyncAt;
      state.lastError = action.payload.errorMessage ?? null;
      state.isSyncing = false;
    },
    updateOfflineCounts: (
      state,
      action: PayloadAction<{
        pendingCount: number;
        conflictCount: number;
        failedCount: number;
        lastSyncAt?: string | null;
      }>
    ) => {
      state.pendingCount = action.payload.pendingCount;
      state.conflictCount = action.payload.conflictCount;
      state.failedCount = action.payload.failedCount;
      if (action.payload.lastSyncAt !== undefined) {
        state.lastSyncAt = action.payload.lastSyncAt;
      }
      if (!state.isSyncing) {
        if (state.conflictCount > 0) state.syncState = "CONFLICTS_PENDING";
        else if (state.connectivity === "OFFLINE") state.syncState = "OFFLINE";
        else if (state.pendingCount > 0) state.syncState = "SYNC_PENDING";
        else if (state.failedCount > 0) state.syncState = "SYNC_ERROR";
        else state.syncState = "SYNCED";
      }
    },
    resetOfflineState: () => initialState,
  },
});

export const {
  setOfflineDbReady,
  setConnectivityStatus,
  setSyncing,
  applySyncSummaryState,
  updateOfflineCounts,
  resetOfflineState,
} = offlineSlice.actions;

export default offlineSlice.reducer;
