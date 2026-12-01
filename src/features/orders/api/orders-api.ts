import { baseApi } from "@/lib/api/base-api";
import {
  OrderDTO,
  OrderListResponseDTO,
  OrderSummaryDTO,
  OrderValidationResultDTO,
} from "@/types/orders/order";
import {
  CreateOrderInput,
  OrderQueryInput,
  ValidateOrderCartInput,
} from "@/types/orders/schemas";

export interface DealershipOptionDTO {
  dealershipId: string;
  name: string;
  code: string;
  city: string;
  status: string;
}

export const ordersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOrders: builder.query<OrderListResponseDTO, Partial<OrderQueryInput> | void>({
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
        return { url: `/orders${qs ? `?${qs}` : ""}`, method: "GET" };
      },
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ id }) => ({ type: "Order" as const, id })),
              { type: "Order", id: "LIST" },
            ]
          : [{ type: "Order", id: "LIST" }],
    }),

    getOrderById: builder.query<{ success: boolean; data: OrderDTO }, string>({
      query: (id) => ({ url: `/orders/${encodeURIComponent(id)}`, method: "GET" }),
      providesTags: (_result, _error, id) => [{ type: "Order", id }],
    }),

    getOrderStatus: builder.query<
      { success: boolean; data: Partial<OrderDTO> },
      string
    >({
      query: (id) => ({ url: `/orders/${encodeURIComponent(id)}/status`, method: "GET" }),
      providesTags: (_result, _error, id) => [{ type: "Order", id }],
    }),

    getOrderSummary: builder.query<{ success: boolean; data: OrderSummaryDTO }, void>({
      query: () => ({ url: "/orders/summary", method: "GET" }),
      providesTags: [{ type: "OrderSummary", id: "CURRENT" }],
    }),

    getAuthorizedDealerships: builder.query<
      { success: boolean; data: DealershipOptionDTO[] },
      void
    >({
      query: () => ({ url: "/dealerships?status=ACTIVE&limit=50", method: "GET" }),
      providesTags: [{ type: "Dealership", id: "LIST" }],
    }),

    validateOrderCart: builder.mutation<
      { success: boolean; data: OrderValidationResultDTO },
      ValidateOrderCartInput
    >({
      query: (body) => ({
        url: "/orders/validate",
        method: "POST",
        body,
      }),
    }),

    createOrder: builder.mutation<
      { success: boolean; isIdempotentReplay: boolean; data: OrderDTO },
      CreateOrderInput
    >({
      query: (body) => ({
        url: "/orders",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "Order", id: "LIST" },
        { type: "OrderSummary", id: "CURRENT" },
      ],
    }),

    retryOrder: builder.mutation<{ success: boolean; message: string; data: OrderDTO }, string>({
      query: (id) => ({
        url: `/orders/${encodeURIComponent(id)}/retry`,
        method: "POST",
        body: {},
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Order", id },
        { type: "Order", id: "LIST" },
        { type: "OrderSummary", id: "CURRENT" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetOrdersQuery,
  useGetOrderByIdQuery,
  useGetOrderStatusQuery,
  useGetOrderSummaryQuery,
  useGetAuthorizedDealershipsQuery,
  useValidateOrderCartMutation,
  useCreateOrderMutation,
  useRetryOrderMutation,
} = ordersApi;
