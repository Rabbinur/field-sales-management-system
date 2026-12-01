import { baseApi } from "@/lib/api/base-api";
import {
  PreOrderDTO,
  PreOrderListResponseDTO,
  PreOrderSummaryDTO,
} from "@/types/pre-orders/pre-order";
import {
  ConfirmPreOrderInput,
  CreatePreOrderInput,
  PreOrderQueryInput,
  ReasonActionInput,
  UpdatePreOrderInput,
} from "@/types/pre-orders/schemas";

export const preOrdersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPreOrders: builder.query<
      PreOrderListResponseDTO,
      Partial<PreOrderQueryInput> | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params) {
          if (params.page) sp.set("page", String(params.page));
          if (params.limit) sp.set("limit", String(params.limit));
          if (params.search) sp.set("search", params.search);
          if (params.status && params.status !== "ALL") sp.set("status", params.status);
          if (params.dealershipId) sp.set("dealershipId", params.dealershipId);
          if (params.fromDate) sp.set("fromDate", params.fromDate);
          if (params.toDate) sp.set("toDate", params.toDate);
        }
        const qs = sp.toString();
        return { url: `/pre-orders${qs ? `?${qs}` : ""}`, method: "GET" };
      },
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ id }) => ({ type: "PreOrder" as const, id })),
              { type: "PreOrder", id: "LIST" },
            ]
          : [{ type: "PreOrder", id: "LIST" }],
    }),

    getPreOrderById: builder.query<{ success: boolean; data: PreOrderDTO }, string>({
      query: (id) => ({ url: `/pre-orders/${encodeURIComponent(id)}`, method: "GET" }),
      providesTags: (_result, _error, id) => [{ type: "PreOrder", id }],
    }),

    getPreOrderSummary: builder.query<{ success: boolean; data: PreOrderSummaryDTO }, void>({
      query: () => ({ url: "/pre-orders/summary", method: "GET" }),
      providesTags: [{ type: "PreOrderSummary", id: "CURRENT" }],
    }),

    createPreOrder: builder.mutation<
      { success: boolean; isDuplicateReplay: boolean; data: PreOrderDTO },
      CreatePreOrderInput
    >({
      query: (body) => ({ url: "/pre-orders", method: "POST", body }),
      invalidatesTags: [
        { type: "PreOrder", id: "LIST" },
        { type: "PreOrderSummary", id: "CURRENT" },
      ],
    }),

    updatePreOrder: builder.mutation<
      { success: boolean; data: PreOrderDTO },
      { id: string; body: UpdatePreOrderInput }
    >({
      query: ({ id, body }) => ({
        url: `/pre-orders/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "PreOrder", id },
        { type: "PreOrder", id: "LIST" },
        { type: "PreOrderSummary", id: "CURRENT" },
      ],
    }),

    submitPreOrder: builder.mutation<{ success: boolean; data: PreOrderDTO }, string>({
      query: (id) => ({
        url: `/pre-orders/${encodeURIComponent(id)}/submit`,
        method: "POST",
        body: {},
      }),
      invalidatesTags: (_res, _err, id) => [
        { type: "PreOrder", id },
        { type: "PreOrder", id: "LIST" },
        { type: "PreOrderSummary", id: "CURRENT" },
      ],
    }),

    confirmPreOrder: builder.mutation<
      { success: boolean; data: PreOrderDTO },
      { id: string; body?: ConfirmPreOrderInput }
    >({
      query: ({ id, body }) => ({
        url: `/pre-orders/${encodeURIComponent(id)}/confirm`,
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "PreOrder", id },
        { type: "PreOrder", id: "LIST" },
        { type: "PreOrderSummary", id: "CURRENT" },
      ],
    }),

    rejectPreOrder: builder.mutation<
      { success: boolean; data: PreOrderDTO },
      { id: string; body: ReasonActionInput }
    >({
      query: ({ id, body }) => ({
        url: `/pre-orders/${encodeURIComponent(id)}/reject`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "PreOrder", id },
        { type: "PreOrder", id: "LIST" },
        { type: "PreOrderSummary", id: "CURRENT" },
      ],
    }),

    cancelPreOrder: builder.mutation<
      { success: boolean; data: PreOrderDTO },
      { id: string; body: ReasonActionInput }
    >({
      query: ({ id, body }) => ({
        url: `/pre-orders/${encodeURIComponent(id)}/cancel`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "PreOrder", id },
        { type: "PreOrder", id: "LIST" },
        { type: "PreOrderSummary", id: "CURRENT" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetPreOrdersQuery,
  useGetPreOrderByIdQuery,
  useGetPreOrderSummaryQuery,
  useCreatePreOrderMutation,
  useUpdatePreOrderMutation,
  useSubmitPreOrderMutation,
  useConfirmPreOrderMutation,
  useRejectPreOrderMutation,
  useCancelPreOrderMutation,
} = preOrdersApi;
