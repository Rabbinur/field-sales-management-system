import { baseApi } from "@/redux/base-api";

export const erpApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getErpConfig: builder.query<{ success: boolean; data?: any; config?: any; error?: string }, void>({
      query: () => "/integrations/erp",
      providesTags: ["ERPConfig"],
    }),
    saveErpConfig: builder.mutation<{ success: boolean; config?: any; data?: any; error?: string }, Record<string, unknown>>({
      query: (body) => ({
        url: "/integrations/erp",
        method: "PUT",
        body,
      }),
      invalidatesTags: ["ERPConfig", "ERPHealth", "ERPStatus"],
    }),
    getErpOutbox: builder.query<
      { success: boolean; summary?: any; events?: any[]; items?: any[]; error?: string },
      { limit?: number } | void
    >({
      query: (params) => `/integrations/erp/outbox?limit=${params?.limit ?? 10}`,
      providesTags: ["Outbox"],
    }),
    processErpOutbox: builder.mutation<
      { success: boolean; processed?: number; message?: string; error?: string },
      { batchSize?: number } | void
    >({
      query: (body) => ({
        url: "/integrations/erp/outbox/process",
        method: "POST",
        body: body ?? { batchSize: 10 },
      }),
      invalidatesTags: ["Outbox", "Order", "CatalogSync"],
    }),
    checkErpHealth: builder.mutation<{ success: boolean; data?: any; health?: any; error?: string }, void>({
      query: () => ({
        url: "/integrations/erp/health",
        method: "POST",
      }),
      invalidatesTags: ["ERPHealth", "ERPConfig", "ERPStatus"],
    }),
  }),
});

export const {
  useGetErpConfigQuery,
  useSaveErpConfigMutation,
  useGetErpOutboxQuery,
  useProcessErpOutboxMutation,
  useCheckErpHealthMutation,
} = erpApi;
