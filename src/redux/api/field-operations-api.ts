import { baseApi } from "@/redux/base-api";

export interface FieldQueryParams {
  dealershipId?: string;
  search?: string;
  status?: string;
  day?: string;
  plannedDate?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

function buildQuery(path: string, params?: FieldQueryParams): string {
  if (!params) return path;
  const sp = new URLSearchParams();
  if (params.dealershipId && params.dealershipId !== "ALL" && params.dealershipId !== "all") {
    sp.set("dealershipId", params.dealershipId);
  }
  if (params.search) sp.set("search", params.search);
  if (params.status && params.status !== "ALL") sp.set("status", params.status);
  if (params.day && params.day !== "ALL") sp.set("day", params.day);
  if (params.plannedDate) sp.set("plannedDate", params.plannedDate);
  if (params.startDate) sp.set("startDate", params.startDate);
  if (params.endDate) sp.set("endDate", params.endDate);
  if (params.page) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}

export const fieldOperationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOutlets: builder.query<{ success: boolean; outlets?: any[]; pagination?: any; error?: string }, FieldQueryParams | void>({
      query: (params) => buildQuery("/outlets", params ?? undefined),
      providesTags: ["Outlet"],
    }),
    createOutlet: builder.mutation<{ success: boolean; outlet?: any; error?: string }, Record<string, unknown>>({
      query: (body) => ({ url: "/outlets", method: "POST", body }),
      invalidatesTags: ["Outlet"],
    }),
    updateOutlet: builder.mutation<{ success: boolean; outlet?: any; error?: string }, { outletId: string; body: Record<string, unknown> }>({
      query: ({ outletId, body }) => ({ url: `/outlets/${encodeURIComponent(outletId)}`, method: "PUT", body }),
      invalidatesTags: ["Outlet"],
    }),
    getBeats: builder.query<{ success: boolean; beats?: any[]; pagination?: any; error?: string }, FieldQueryParams | void>({
      query: (params) => buildQuery("/beats", params ?? undefined),
      providesTags: ["Beat"],
    }),
    createBeat: builder.mutation<{ success: boolean; beat?: any; error?: string }, Record<string, unknown>>({
      query: (body) => ({ url: "/beats", method: "POST", body }),
      invalidatesTags: ["Beat"],
    }),
    getRoutes: builder.query<{ success: boolean; routes?: any[]; pagination?: any; error?: string }, FieldQueryParams | void>({
      query: (params) => buildQuery("/routes", params ?? undefined),
      providesTags: ["Route"],
    }),
    createRoute: builder.mutation<{ success: boolean; route?: any; error?: string }, Record<string, unknown>>({
      query: (body) => ({ url: "/routes", method: "POST", body }),
      invalidatesTags: ["Route"],
    }),
    getVisits: builder.query<{ success: boolean; visits?: any[]; pagination?: any; error?: string }, FieldQueryParams | void>({
      query: (params) => buildQuery("/visits", params ?? undefined),
      providesTags: ["Visit"],
    }),
    createVisit: builder.mutation<{ success: boolean; visit?: any; error?: string }, Record<string, unknown>>({
      query: (body) => ({ url: "/visits", method: "POST", body }),
      invalidatesTags: ["Visit"],
    }),
    checkInVisit: builder.mutation<{ success: boolean; visit?: any; error?: string }, { visitId: string; body: Record<string, unknown> }>({
      query: ({ visitId, body }) => ({ url: `/visits/${encodeURIComponent(visitId)}/check-in`, method: "POST", body }),
      invalidatesTags: ["Visit"],
    }),
    checkOutVisit: builder.mutation<{ success: boolean; visit?: any; error?: string }, { visitId: string; body: Record<string, unknown> }>({
      query: ({ visitId, body }) => ({ url: `/visits/${encodeURIComponent(visitId)}/check-out`, method: "POST", body }),
      invalidatesTags: ["Visit"],
    }),
    getSalesReps: builder.query<{ success: boolean; salesReps?: any[]; error?: string }, { dealershipId?: string } | void>({
      query: (params) =>
        params?.dealershipId
          ? `/sales-reps?dealershipId=${encodeURIComponent(params.dealershipId)}`
          : "/sales-reps",
      providesTags: ["SalesRep"],
    }),
  }),
});

export const {
  useGetOutletsQuery,
  useCreateOutletMutation,
  useUpdateOutletMutation,
  useGetBeatsQuery,
  useCreateBeatMutation,
  useGetRoutesQuery,
  useCreateRouteMutation,
  useGetVisitsQuery,
  useCreateVisitMutation,
  useCheckInVisitMutation,
  useCheckOutVisitMutation,
  useGetSalesRepsQuery,
} = fieldOperationsApi;
