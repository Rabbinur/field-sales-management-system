import { baseApi } from "@/lib/api/base-api";
import type { PushOperationInput, PushOutcomeCode, ConflictType } from "@/types/offline";
import type { PullSyncPayload } from "@/lib/offline/sync/sync-pull";

export interface SyncStatusResponse {
  success: boolean;
  reachable: boolean;
  authenticated: boolean;
  serverTime: string;
}

export interface SyncBootstrapResponse extends PullSyncPayload {
  success: boolean;
}

export interface SyncPushResponse {
  success: boolean;
  results: Array<{
    operationId: string;
    outcome: PushOutcomeCode;
    conflictType?: ConflictType;
    message: string;
    serverAck?: Record<string, unknown>;
    serverSnapshot?: Record<string, unknown>;
  }>;
}

export const syncApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSyncStatus: builder.query<SyncStatusResponse, void>({
      query: () => "/sync/status",
    }),
    getSyncBootstrap: builder.query<SyncBootstrapResponse, void>({
      query: () => "/sync/bootstrap",
    }),
    getSyncPull: builder.query<SyncBootstrapResponse & { hasMore: boolean }, { cursor?: string; limit?: number }>({
      query: ({ cursor, limit = 100 }) => {
        const params = new URLSearchParams();
        if (cursor) params.set("cursor", cursor);
        params.set("limit", String(limit));
        return `/sync/pull?${params.toString()}`;
      },
    }),
    pushSyncBatch: builder.mutation<SyncPushResponse, { operations: PushOperationInput[] }>({
      query: (body) => ({
        url: "/sync/push",
        method: "POST",
        body,
      }),
    }),
  }),
});

export const {
  useGetSyncStatusQuery,
  useLazyGetSyncBootstrapQuery,
  useLazyGetSyncPullQuery,
  usePushSyncBatchMutation,
} = syncApi;
