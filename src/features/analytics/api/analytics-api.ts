import { baseApi } from "@/lib/api/base-api";
import type {
  AnalyticsFilterInput,
  CategoryPerformanceDTO,
  DealershipPerformanceDTO,
  ProductPerformanceDTO,
  SalesOverviewKpisDTO,
  SalesTrendPointDTO,
  SrPerformanceDTO,
  VisitAnalyticsDTO,
} from "@/types/targets-analytics";

function buildFilterQs(filters?: Partial<AnalyticsFilterInput>): string {
  if (!filters) return "";
  const sp = new URLSearchParams();
  if (filters.startDate) sp.set("startDate", filters.startDate);
  if (filters.endDate) sp.set("endDate", filters.endDate);
  if (filters.timezone) sp.set("timezone", filters.timezone);
  if (filters.dealershipId && filters.dealershipId !== "ALL") sp.set("dealershipId", filters.dealershipId);
  if (filters.srId) sp.set("srId", filters.srId);
  if (filters.sku) sp.set("sku", filters.sku);
  if (filters.categoryId) sp.set("categoryId", filters.categoryId);
  if (filters.beatId) sp.set("beatId", filters.beatId);
  if (filters.routeId) sp.set("routeId", filters.routeId);
  if (filters.granularity) sp.set("granularity", filters.granularity);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAnalyticsOverview: builder.query<{ success: boolean; data: SalesOverviewKpisDTO }, Partial<AnalyticsFilterInput> | void>({
      query: (filters) => `/analytics/overview${buildFilterQs(filters ?? undefined)}`,
      providesTags: ["Analytics"],
    }),
    getSalesTrends: builder.query<{ success: boolean; data: SalesTrendPointDTO[] }, Partial<AnalyticsFilterInput> | void>({
      query: (filters) => `/analytics/sales/trends${buildFilterQs(filters ?? undefined)}`,
      providesTags: ["Analytics"],
    }),
    getDealershipComparison: builder.query<{ success: boolean; data: DealershipPerformanceDTO[] }, Partial<AnalyticsFilterInput> | void>({
      query: (filters) => `/analytics/dealerships${buildFilterQs(filters ?? undefined)}`,
      providesTags: ["Analytics"],
    }),
    getSrPerformance: builder.query<{ success: boolean; data: SrPerformanceDTO[] }, Partial<AnalyticsFilterInput> | void>({
      query: (filters) => `/analytics/sales-representatives${buildFilterQs(filters ?? undefined)}`,
      providesTags: ["Analytics"],
    }),
    getVisitAnalytics: builder.query<{ success: boolean; data: VisitAnalyticsDTO }, Partial<AnalyticsFilterInput> | void>({
      query: (filters) => `/analytics/visits${buildFilterQs(filters ?? undefined)}`,
      providesTags: ["Analytics"],
    }),
    getProductAnalytics: builder.query<
      { success: boolean; data: { products: ProductPerformanceDTO[]; categories: CategoryPerformanceDTO[] } },
      Partial<AnalyticsFilterInput> | void
    >({
      query: (filters) => `/analytics/products${buildFilterQs(filters ?? undefined)}`,
      providesTags: ["Analytics"],
    }),
  }),
});

export const {
  useGetAnalyticsOverviewQuery,
  useGetSalesTrendsQuery,
  useGetDealershipComparisonQuery,
  useGetSrPerformanceQuery,
  useGetVisitAnalyticsQuery,
  useGetProductAnalyticsQuery,
} = analyticsApi;
