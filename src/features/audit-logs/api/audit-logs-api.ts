import { baseApi } from "@/lib/api/base-api";
import type { AuditLogDTO, AuditSummaryDTO } from "@/types/notifications-audit";

export interface AuditLogQueryParams {
  startDate?: string;
  endDate?: string;
  actorUserId?: string;
  actorRole?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  outcome?: string;
  dealershipId?: string;
  correlationId?: string;
  page?: number;
  limit?: number;
}

function buildAuditQs(params?: AuditLogQueryParams): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  if (params.startDate) sp.set("startDate", params.startDate);
  if (params.endDate) sp.set("endDate", params.endDate);
  if (params.actorUserId) sp.set("actorUserId", params.actorUserId);
  if (params.actorRole) sp.set("actorRole", params.actorRole);
  if (params.action) sp.set("action", params.action);
  if (params.resourceType) sp.set("resourceType", params.resourceType);
  if (params.resourceId) sp.set("resourceId", params.resourceId);
  if (params.outcome && params.outcome !== "ALL") sp.set("outcome", params.outcome);
  if (params.dealershipId && params.dealershipId !== "ALL") sp.set("dealershipId", params.dealershipId);
  if (params.correlationId) sp.set("correlationId", params.correlationId);
  if (params.page) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const auditLogsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAuditLogs: builder.query<
      {
        success: boolean;
        logs: AuditLogDTO[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      },
      AuditLogQueryParams | void
    >({
      query: (params) => `/audit-logs${buildAuditQs(params ?? undefined)}`,
      providesTags: ["AuditLog"],
    }),
    getAuditLogById: builder.query<{ success: boolean; log: AuditLogDTO }, string>({
      query: (id) => `/audit-logs/${encodeURIComponent(id)}`,
      providesTags: (_r, _e, id) => [{ type: "AuditLog", id }],
    }),
    getAuditSummary: builder.query<
      { success: boolean; summary: AuditSummaryDTO },
      { startDate?: string; endDate?: string; dealershipId?: string } | void
    >({
      query: (params) => `/audit-logs/summary${buildAuditQs(params ?? undefined)}`,
      providesTags: ["AuditLog"],
    }),
  }),
});

export const {
  useGetAuditLogsQuery,
  useGetAuditLogByIdQuery,
  useGetAuditSummaryQuery,
} = auditLogsApi;
