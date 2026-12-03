import { baseApi } from "@/redux/base-api";

export const motherErpApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    searchErpCustomers: builder.query<
      { success: boolean; data?: any[]; items?: any[]; error?: string },
      { search?: string; limit?: number } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.search) sp.set("search", params.search);
        if (params?.limit) sp.set("limit", String(params.limit));
        return `/integrations/erp/customers?${sp.toString()}`;
      },
      providesTags: ["ERPCustomer"],
    }),
    getErpCustomerProfile: builder.query<
      { success: boolean; data?: any; error?: string },
      { id: string; dealershipId?: string }
    >({
      query: ({ id, dealershipId }) =>
        `/integrations/erp/customers/${encodeURIComponent(id)}${
          dealershipId ? `?dealershipId=${encodeURIComponent(dealershipId)}` : ""
        }`,
      providesTags: ["ERPCustomer"],
    }),
    createErpCustomer: builder.mutation<
      { success: boolean; data?: any; customer?: any; error?: string },
      { name: string; shopName: string; phone: string; address?: string; creditLimit?: number; dealershipId?: string }
    >({
      query: (body) => ({
        url: "/integrations/erp/customers",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ERPCustomer"],
    }),
    updateErpCustomer: builder.mutation<
      { success: boolean; data?: any; error?: string },
      { id: string; name?: string; shopName?: string; phone?: string; address?: string; creditLimit?: number }
    >({
      query: ({ id, ...body }) => ({
        url: `/integrations/erp/customers/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["ERPCustomer"],
    }),
    listErpOrders: builder.query<
      { success: boolean; data?: any; error?: string },
      { dealershipId?: string; status?: string; page?: number; limit?: number } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.dealershipId) sp.set("dealershipId", params.dealershipId);
        if (params?.status) sp.set("status", params.status);
        if (params?.page) sp.set("page", String(params.page));
        if (params?.limit) sp.set("limit", String(params.limit));
        return `/integrations/erp/orders?${sp.toString()}`;
      },
      providesTags: ["ERPOrder"],
    }),
    submitErpOrder: builder.mutation<
      { success: boolean; data?: any; order?: any; error?: string },
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/integrations/erp/orders",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ERPOrder", "Order"],
    }),
    updateErpOrder: builder.mutation<
      { success: boolean; data?: any; error?: string },
      { id: string; items: Array<{ sku?: string; variantId?: string; quantity: number }>; notes?: string; reason?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/integrations/erp/orders/${encodeURIComponent(id)}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["ERPOrder", "Order"],
    }),
    cancelErpOrder: builder.mutation<
      { success: boolean; data?: any; error?: string },
      { id: string; reason: string }
    >({
      query: ({ id, reason }) => ({
        url: `/integrations/erp/orders/${encodeURIComponent(id)}/cancel`,
        method: "POST",
        body: { reason },
      }),
      invalidatesTags: ["ERPOrder", "Order"],
    }),
    listErpCollections: builder.query<
      { success: boolean; data?: any; error?: string },
      { customerId?: string; orderId?: string; dealershipId?: string } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.customerId) sp.set("customerId", params.customerId);
        if (params?.orderId) sp.set("orderId", params.orderId);
        if (params?.dealershipId) sp.set("dealershipId", params.dealershipId);
        return `/integrations/erp/collections?${sp.toString()}`;
      },
      providesTags: ["ERPCollection"],
    }),
    recordErpCollection: builder.mutation<
      { success: boolean; data?: any; error?: string },
      {
        orderId?: string;
        customerId?: string;
        dealershipId?: string;
        amount: number;
        paymentMethod?: "cash";
        transactionReference?: string;
        notes?: string;
        idempotencyKey: string;
      }
    >({
      query: (body) => ({
        url: "/integrations/erp/collections",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ERPCollection", "ERPCustomer"],
    }),
    verifyErpCollection: builder.mutation<
      { success: boolean; data?: any; error?: string },
      { id: string }
    >({
      query: ({ id }) => ({
        url: `/integrations/erp/collections/${encodeURIComponent(id)}/verify`,
        method: "POST",
      }),
      invalidatesTags: ["ERPCollection", "ERPCustomer"],
    }),
  }),
});

export const {
  useSearchErpCustomersQuery,
  useGetErpCustomerProfileQuery,
  useCreateErpCustomerMutation,
  useUpdateErpCustomerMutation,
  useListErpOrdersQuery,
  useSubmitErpOrderMutation,
  useUpdateErpOrderMutation,
  useCancelErpOrderMutation,
  useListErpCollectionsQuery,
  useRecordErpCollectionMutation,
  useVerifyErpCollectionMutation,
} = motherErpApi;
