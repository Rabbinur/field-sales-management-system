import { baseApi } from "@/lib/api/base-api";
import {
  ReconciliationDTO,
  ReconciliationListResponseDTO,
  ReconciliationRunDTO,
  ReconciliationSummaryDTO,
} from "@/types/reconciliation/reconciliation";
import {
  ReconciliationQueryInput,
  ResolveReconciliationInput,
  TriggerReconciliationInput,
} from "@/types/reconciliation/schemas";

export const reconciliationApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getReconciliations: builder.query<
      ReconciliationListResponseDTO,
      Partial<ReconciliationQueryInput> | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params) {
          if (params.page) sp.set("page", String(params.page));
          if (params.limit) sp.set("limit", String(params.limit));
          if (params.search) sp.set("search", params.search);
          if (params.status && params.status !== "ALL") sp.set("status", params.status);
          if (params.severity && params.severity !== "ALL") sp.set("severity", params.severity);
          if (params.sourceType && params.sourceType !== "ALL")
            sp.set("sourceType", params.sourceType);
          if (params.dealershipId) sp.set("dealershipId", params.dealershipId);
        }
        const qs = sp.toString();
        return { url: `/reconciliation${qs ? `?${qs}` : ""}`, method: "GET" };
      },
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ id }) => ({ type: "Reconciliation" as const, id })),
              { type: "Reconciliation", id: "LIST" },
            ]
          : [{ type: "Reconciliation", id: "LIST" }],
    }),

    getReconciliationById: builder.query<{ success: boolean; data: ReconciliationDTO }, string>({
      query: (id) => ({ url: `/reconciliation/${encodeURIComponent(id)}`, method: "GET" }),
      providesTags: (_res, _err, id) => [{ type: "Reconciliation", id }],
    }),

    getReconciliationSummary: builder.query<
      { success: boolean; data: ReconciliationSummaryDTO },
      void
    >({
      query: () => ({ url: "/reconciliation/summary", method: "GET" }),
      providesTags: [{ type: "ReconciliationSummary", id: "CURRENT" }],
    }),

    getReconciliationRuns: builder.query<
      { success: boolean; data: ReconciliationRunDTO[] },
      void
    >({
      query: () => ({ url: "/reconciliation/runs?limit=10", method: "GET" }),
      providesTags: [{ type: "ReconciliationRun", id: "LIST" }],
    }),

    triggerReconciliationRun: builder.mutation<
      { success: boolean; data: ReconciliationRunDTO },
      TriggerReconciliationInput | void
    >({
      query: (body) => ({
        url: "/reconciliation/run",
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: [
        { type: "Reconciliation", id: "LIST" },
        { type: "ReconciliationSummary", id: "CURRENT" },
        { type: "ReconciliationRun", id: "LIST" },
        { type: "Order", id: "LIST" },
      ],
    }),

    retryReconciliation: builder.mutation<
      { success: boolean; data: ReconciliationRunDTO },
      string
    >({
      query: (id) => ({
        url: `/reconciliation/${encodeURIComponent(id)}/retry`,
        method: "POST",
        body: {},
      }),
      invalidatesTags: (_res, _err, id) => [
        { type: "Reconciliation", id },
        { type: "Reconciliation", id: "LIST" },
        { type: "ReconciliationSummary", id: "CURRENT" },
        { type: "ReconciliationRun", id: "LIST" },
      ],
    }),

    resolveReconciliation: builder.mutation<
      { success: boolean; data: ReconciliationDTO },
      { id: string; body: ResolveReconciliationInput }
    >({
      query: ({ id, body }) => ({
        url: `/reconciliation/${encodeURIComponent(id)}/resolve`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "Reconciliation", id },
        { type: "Reconciliation", id: "LIST" },
        { type: "ReconciliationSummary", id: "CURRENT" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetReconciliationsQuery,
  useGetReconciliationByIdQuery,
  useGetReconciliationSummaryQuery,
  useGetReconciliationRunsQuery,
  useTriggerReconciliationRunMutation,
  useRetryReconciliationMutation,
  useResolveReconciliationMutation,
} = reconciliationApi;
