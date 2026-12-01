import { baseApi } from "@/lib/api/base-api";
import {
  CustomOrderDTO,
  CustomOrderListResponseDTO,
  DegradedSummaryDTO,
  ErpOperationalStatusDTO,
} from "@/types/custom-orders/custom-order";
import {
  ApproveCustomOrderInput,
  CreateCustomOrderInput,
  CustomOrderQueryInput,
  CustomReasonInput,
  UpdateCustomOrderInput,
} from "@/types/custom-orders/schemas";

export const customOrdersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getErpOperationalStatus: builder.query<
      { success: boolean; data: ErpOperationalStatusDTO },
      void
    >({
      query: () => ({ url: "/erp/status", method: "GET" }),
      providesTags: [{ type: "ERPStatus", id: "CURRENT" }],
    }),

    getCustomOrders: builder.query<
      CustomOrderListResponseDTO,
      Partial<CustomOrderQueryInput> | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params) {
          if (params.page) sp.set("page", String(params.page));
          if (params.limit) sp.set("limit", String(params.limit));
          if (params.search) sp.set("search", params.search);
          if (params.status && params.status !== "ALL") sp.set("status", params.status);
          if (params.degradedOnly) sp.set("degradedOnly", "true");
          if (params.dealershipId) sp.set("dealershipId", params.dealershipId);
        }
        const qs = sp.toString();
        return { url: `/custom-orders${qs ? `?${qs}` : ""}`, method: "GET" };
      },
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ id }) => ({ type: "CustomOrder" as const, id })),
              { type: "CustomOrder", id: "LIST" },
            ]
          : [{ type: "CustomOrder", id: "LIST" }],
    }),

    getCustomOrderById: builder.query<{ success: boolean; data: CustomOrderDTO }, string>({
      query: (id) => ({ url: `/custom-orders/${encodeURIComponent(id)}`, method: "GET" }),
      providesTags: (_res, _err, id) => [{ type: "CustomOrder", id }],
    }),

    getDegradedSummary: builder.query<{ success: boolean; data: DegradedSummaryDTO }, void>({
      query: () => ({ url: "/custom-orders/degraded-summary", method: "GET" }),
      providesTags: [{ type: "CustomOrderSummary", id: "CURRENT" }],
    }),

    createCustomOrder: builder.mutation<
      { success: boolean; isDuplicateReplay: boolean; data: CustomOrderDTO },
      CreateCustomOrderInput
    >({
      query: (body) => ({ url: "/custom-orders", method: "POST", body }),
      invalidatesTags: [
        { type: "CustomOrder", id: "LIST" },
        { type: "CustomOrderSummary", id: "CURRENT" },
        { type: "ERPStatus", id: "CURRENT" },
      ],
    }),

    updateCustomOrder: builder.mutation<
      { success: boolean; data: CustomOrderDTO },
      { id: string; body: UpdateCustomOrderInput }
    >({
      query: ({ id, body }) => ({
        url: `/custom-orders/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "CustomOrder", id },
        { type: "CustomOrder", id: "LIST" },
        { type: "CustomOrderSummary", id: "CURRENT" },
      ],
    }),

    submitCustomOrder: builder.mutation<{ success: boolean; data: CustomOrderDTO }, string>({
      query: (id) => ({
        url: `/custom-orders/${encodeURIComponent(id)}/submit`,
        method: "POST",
        body: {},
      }),
      invalidatesTags: (_res, _err, id) => [
        { type: "CustomOrder", id },
        { type: "CustomOrder", id: "LIST" },
        { type: "CustomOrderSummary", id: "CURRENT" },
      ],
    }),

    approveCustomOrder: builder.mutation<
      { success: boolean; data: CustomOrderDTO },
      { id: string; body?: ApproveCustomOrderInput }
    >({
      query: ({ id, body }) => ({
        url: `/custom-orders/${encodeURIComponent(id)}/approve`,
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "CustomOrder", id },
        { type: "CustomOrder", id: "LIST" },
        { type: "CustomOrderSummary", id: "CURRENT" },
      ],
    }),

    rejectCustomOrder: builder.mutation<
      { success: boolean; data: CustomOrderDTO },
      { id: string; body: CustomReasonInput }
    >({
      query: ({ id, body }) => ({
        url: `/custom-orders/${encodeURIComponent(id)}/reject`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "CustomOrder", id },
        { type: "CustomOrder", id: "LIST" },
        { type: "CustomOrderSummary", id: "CURRENT" },
      ],
    }),

    cancelCustomOrder: builder.mutation<
      { success: boolean; data: CustomOrderDTO },
      { id: string; body: CustomReasonInput }
    >({
      query: ({ id, body }) => ({
        url: `/custom-orders/${encodeURIComponent(id)}/cancel`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "CustomOrder", id },
        { type: "CustomOrder", id: "LIST" },
        { type: "CustomOrderSummary", id: "CURRENT" },
      ],
    }),

    retryCustomOrder: builder.mutation<{ success: boolean; data: CustomOrderDTO }, string>({
      query: (id) => ({
        url: `/custom-orders/${encodeURIComponent(id)}/retry`,
        method: "POST",
        body: {},
      }),
      invalidatesTags: (_res, _err, id) => [
        { type: "CustomOrder", id },
        { type: "CustomOrder", id: "LIST" },
        { type: "CustomOrderSummary", id: "CURRENT" },
        { type: "ERPStatus", id: "CURRENT" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetErpOperationalStatusQuery,
  useGetCustomOrdersQuery,
  useGetCustomOrderByIdQuery,
  useGetDegradedSummaryQuery,
  useCreateCustomOrderMutation,
  useUpdateCustomOrderMutation,
  useSubmitCustomOrderMutation,
  useApproveCustomOrderMutation,
  useRejectCustomOrderMutation,
  useCancelCustomOrderMutation,
  useRetryCustomOrderMutation,
} = customOrdersApi;
