import { baseApi } from "@/lib/api/base-api";
import {
  CatalogProductDTO,
  CatalogCategoryDTO,
  CatalogSyncStatusDTO,
  CatalogListResponseDTO,
} from "@/types/catalog/product";
import { CatalogProductQueryInput, TriggerSyncInput } from "@/types/catalog/schemas";

export const productsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getProducts: builder.query<CatalogListResponseDTO, Partial<CatalogProductQueryInput> | void>({
      query: (params) => {
        const queryParams = new URLSearchParams();
        if (params) {
          if (params.page) queryParams.set("page", String(params.page));
          if (params.limit) queryParams.set("limit", String(params.limit));
          if (params.search) queryParams.set("search", params.search);
          if (params.category && params.category !== "ALL") queryParams.set("category", params.category);
          if (params.status && params.status !== "ALL") queryParams.set("status", params.status);
          if (params.inStockOnly) queryParams.set("inStockOnly", "true");
          if (params.dealershipId) queryParams.set("dealershipId", params.dealershipId);
        }
        const qs = queryParams.toString();
        return {
          url: `/products${qs ? `?${qs}` : ""}`,
          method: "GET",
        };
      },
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ id }) => ({ type: "Product" as const, id })),
              { type: "Product", id: "LIST" },
            ]
          : [{ type: "Product", id: "LIST" }],
    }),

    getProductById: builder.query<
      { success: boolean; data: CatalogProductDTO },
      { id: string; checkStock?: boolean }
    >({
      query: ({ id, checkStock = true }) => ({
        url: `/products/${encodeURIComponent(id)}?checkStock=${checkStock}`,
        method: "GET",
      }),
      providesTags: (_result, _error, { id }) => [{ type: "Product", id }],
    }),

    getCategories: builder.query<{ success: boolean; data: CatalogCategoryDTO[] }, void>({
      query: () => ({
        url: "/products/categories",
        method: "GET",
      }),
      providesTags: [{ type: "Category", id: "LIST" }],
    }),

    getCatalogSyncStatus: builder.query<{ success: boolean; data: CatalogSyncStatusDTO }, void>({
      query: () => ({
        url: "/products/sync",
        method: "GET",
      }),
      providesTags: [{ type: "CatalogSync", id: "STATUS" }],
    }),

    triggerCatalogSync: builder.mutation<
      { success: boolean; message: string; data: unknown },
      TriggerSyncInput | void
    >({
      query: (body) => ({
        url: "/products/sync",
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: [
        { type: "Product", id: "LIST" },
        { type: "Category", id: "LIST" },
        { type: "CatalogSync", id: "STATUS" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetProductsQuery,
  useGetProductByIdQuery,
  useGetCategoriesQuery,
  useGetCatalogSyncStatusQuery,
  useTriggerCatalogSyncMutation,
} = productsApi;
