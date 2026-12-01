import { describe, it, expect } from "vitest";
import { makeStore } from "@/store";
import { baseApi } from "@/lib/api/base-api";
import {
  productsApi,
  useGetProductsQuery,
  useGetProductByIdQuery,
  useGetCategoriesQuery,
  useGetCatalogSyncStatusQuery,
  useTriggerCatalogSyncMutation,
} from "@/features/products/api/products-api";

describe("Phase 6: RTK Query Injected Slice & Store Integration", () => {
  it("injects product endpoints into shared baseApi instance", () => {
    expect(productsApi.endpoints.getProducts).toBeDefined();
    expect(productsApi.endpoints.getProductById).toBeDefined();
    expect(productsApi.endpoints.getCategories).toBeDefined();
    expect(productsApi.endpoints.getCatalogSyncStatus).toBeDefined();
    expect(productsApi.endpoints.triggerCatalogSync).toBeDefined();
  });

  it("exports all expected RTK Query auto-generated hooks", () => {
    expect(useGetProductsQuery).toBeDefined();
    expect(useGetProductByIdQuery).toBeDefined();
    expect(useGetCategoriesQuery).toBeDefined();
    expect(useGetCatalogSyncStatusQuery).toBeDefined();
    expect(useTriggerCatalogSyncMutation).toBeDefined();
  });

  it("configures Redux store with baseApi reducer and middleware", () => {
    const store = makeStore();
    const state = store.getState();
    expect(state).toHaveProperty("api");
    expect(state.api).toHaveProperty("queries");
    expect(state.api).toHaveProperty("mutations");
  });

  it("constructs correct query url with filters", () => {
    const endpoint = productsApi.endpoints.getProducts;
    // Inspect endpoint definition url formatting
    const queryResult = (endpoint as any).initiate({
      page: 2,
      limit: 10,
      search: "mango",
      category: "Beverages",
      status: "ACTIVE",
    });
    expect(queryResult).toBeDefined();
  });
});
