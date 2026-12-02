import { baseApi } from "@/redux/base-api";

export interface DealershipListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}

export const dealershipsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDealerships: builder.query<
      {
        success: boolean;
        data?: any[];
        dealerships?: any[];
        pagination?: { total: number; totalPages: number; page: number; limit: number };
        error?: string;
      },
      DealershipListParams | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.page) sp.set("page", String(params.page));
        if (params?.limit) sp.set("limit", String(params.limit));
        if (params?.search) sp.set("search", params.search);
        if (params?.status && params.status !== "ALL") sp.set("status", params.status);
        const qs = sp.toString();
        return qs ? `/dealerships?${qs}` : "/dealerships";
      },
      providesTags: ["Dealership"],
    }),
    createDealership: builder.mutation<
      { success: boolean; dealership?: any; error?: string; details?: Record<string, string[]> },
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/dealerships",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Dealership"],
    }),
    updateDealership: builder.mutation<
      { success: boolean; data?: any; dealership?: any; error?: string },
      { dealershipId: string; body: Record<string, unknown> }
    >({
      query: ({ dealershipId, body }) => ({
        url: `/dealerships/${encodeURIComponent(dealershipId)}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Dealership"],
    }),
    transitionDealershipStatus: builder.mutation<
      { success: boolean; dealership?: any; error?: string },
      { dealershipId: string; status: string; reason?: string }
    >({
      query: ({ dealershipId, status, reason }) => ({
        url: `/dealerships/${encodeURIComponent(dealershipId)}/status`,
        method: "PATCH",
        body: { status, reason },
      }),
      invalidatesTags: ["Dealership"],
    }),
  }),
});

export const {
  useGetDealershipsQuery,
  useCreateDealershipMutation,
  useUpdateDealershipMutation,
  useTransitionDealershipStatusMutation,
} = dealershipsApi;
