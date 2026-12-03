import { baseApi } from "@/lib/api/base-api";
import type { SalesTargetDTO } from "@/types/targets-analytics";

export interface TargetListParams {
  targetLevel?: string;
  targetMetric?: string;
  status?: string;
  dealershipId?: string;
  srId?: string;
  page?: number;
  limit?: number;
}

export const targetsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTargets: builder.query<
      { success: boolean; targets: SalesTargetDTO[]; pagination: { page: number; limit: number; total: number; totalPages: number } },
      TargetListParams | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.targetLevel && params.targetLevel !== "ALL") sp.set("targetLevel", params.targetLevel);
        if (params?.targetMetric && params.targetMetric !== "ALL") sp.set("targetMetric", params.targetMetric);
        if (params?.status && params.status !== "ALL") sp.set("status", params.status);
        if (params?.dealershipId && params.dealershipId !== "ALL") sp.set("dealershipId", params.dealershipId);
        if (params?.srId) sp.set("srId", params.srId);
        if (params?.page) sp.set("page", String(params.page));
        if (params?.limit) sp.set("limit", String(params.limit));
        const qs = sp.toString();
        return qs ? `/targets?${qs}` : "/targets";
      },
      providesTags: ["Target"],
    }),
    getTargetById: builder.query<{ success: boolean; target: SalesTargetDTO }, string>({
      query: (id) => `/targets/${encodeURIComponent(id)}`,
      providesTags: (_r, _e, id) => [{ type: "Target", id }, "TargetAchievement"],
    }),
    createTarget: builder.mutation<{ success: boolean; target: SalesTargetDTO }, Record<string, unknown>>({
      query: (body) => ({ url: "/targets", method: "POST", body }),
      invalidatesTags: ["Target", "Analytics"],
    }),
    updateTarget: builder.mutation<{ success: boolean; target: SalesTargetDTO }, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({ url: `/targets/${encodeURIComponent(id)}`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => ["Target", { type: "Target", id }, "Analytics"],
    }),
    assignTarget: builder.mutation<{ success: boolean; target: SalesTargetDTO }, { id: string; body: Record<string, unknown> }>({
      query: ({ id, body }) => ({ url: `/targets/${encodeURIComponent(id)}/assign`, method: "POST", body }),
      invalidatesTags: (_r, _e, { id }) => ["Target", { type: "Target", id }, "Analytics"],
    }),
    pauseTarget: builder.mutation<{ success: boolean; target: SalesTargetDTO }, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({ url: `/targets/${encodeURIComponent(id)}/pause`, method: "POST", body: { reason } }),
      invalidatesTags: (_r, _e, { id }) => ["Target", { type: "Target", id }, "Analytics"],
    }),
    resumeTarget: builder.mutation<{ success: boolean; target: SalesTargetDTO }, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({ url: `/targets/${encodeURIComponent(id)}/resume`, method: "POST", body: { reason } }),
      invalidatesTags: (_r, _e, { id }) => ["Target", { type: "Target", id }, "Analytics"],
    }),
    cancelTarget: builder.mutation<{ success: boolean; target: SalesTargetDTO }, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({ url: `/targets/${encodeURIComponent(id)}/cancel`, method: "POST", body: { reason } }),
      invalidatesTags: (_r, _e, { id }) => ["Target", { type: "Target", id }, "Analytics"],
    }),
  }),
});

export const {
  useGetTargetsQuery,
  useGetTargetByIdQuery,
  useCreateTargetMutation,
  useUpdateTargetMutation,
  useAssignTargetMutation,
  usePauseTargetMutation,
  useResumeTargetMutation,
  useCancelTargetMutation,
} = targetsApi;
