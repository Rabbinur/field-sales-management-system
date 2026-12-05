// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { makeStore } from "@/store";
import { baseApi } from "@/lib/api/base-api";
import { authApi } from "@/redux/api/auth-api";
import { productsApi } from "@/features/products/api/products-api";

const originalFetch = globalThis.fetch;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Phase 16: FSMS RTK Query Architecture", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("handles query success, pagination/search serialization, and distinct cache keys", async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
      calls.push(url);
      return jsonResponse({
        success: true,
        data: [{ sku: "P15-001", name: "গুডলাক এ আর বলপেন", basePrice: 5 }],
        pagination: { page: 2, limit: 20, total: 57, totalPages: 3 },
      });
    }) as typeof fetch;

    const store = makeStore();
    const res1 = await store.dispatch(
      productsApi.endpoints.getProducts.initiate({ search: "গুডলাক", page: 2, limit: 20 })
    );
    const res2 = await store.dispatch(
      productsApi.endpoints.getProducts.initiate({ search: "P15-002", page: 1, limit: 20 })
    );

    expect(res1.status).toBe("fulfilled");
    expect(res2.status).toBe("fulfilled");
    expect(calls.length).toBe(2);
    expect(calls[0]).toContain("page=2");
    expect(calls[1]).toContain("page=1");
  });

  it("handles query failure (401) and mutation failure (400)", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ success: false, error: "Unauthorized" }, 401)
    ) as typeof fetch;

    const store = makeStore();
    const qRes = await store.dispatch(productsApi.endpoints.getProducts.initiate({}));
    expect(qRes.status).toBe("rejected");

    const mRes = await store.dispatch(productsApi.endpoints.triggerCatalogSync.initiate({ forceFullSync: true }));
    expect("error" in mRes).toBe(true);
  });

  it("supports tag invalidation, optimistic updateQueryData, and full cache reset on logout", async () => {
    let productCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
      if (url.includes("/products/sync")) {
        return jsonResponse({ success: true, data: { status: "COMPLETED", productsUpserted: 57 } });
      }
      if (url.includes("/auth/me")) {
        return jsonResponse({ success: true, user: { id: "sr1", name: "SR", email: "sr@test.local", role: "SALES_REPRESENTATIVE" } });
      }
      if (url.includes("/auth/logout")) {
        return jsonResponse({ success: true, message: "Logged out" });
      }
      productCalls += 1;
      return jsonResponse({
        success: true,
        data: [{ sku: "P15-001", name: productCalls === 1 ? "Initial" : "Synced", basePrice: 5 }],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
    }) as typeof fetch;

    const store = makeStore();
    const sub = store.dispatch(productsApi.endpoints.getProducts.initiate({}));
    await sub;
    expect(productCalls).toBe(1);

    await store.dispatch(authApi.endpoints.getMe.initiate());

    store.dispatch(
      productsApi.util.updateQueryData("getProducts", {}, (draft) => {
        if (draft.data?.[0]) draft.data[0].name = "Optimistic Name";
      })
    );
    const optimistic = productsApi.endpoints.getProducts.select({})(store.getState());
    expect(optimistic.data?.data?.[0]?.name).toBe("Optimistic Name");

    await store.dispatch(productsApi.endpoints.triggerCatalogSync.initiate({ forceFullSync: true }));
    await new Promise((r) => setTimeout(r, 25));
    expect(productCalls).toBe(2);

    await store.dispatch(authApi.endpoints.logout.initiate());
    const queriesAfterLogout = store.getState()[baseApi.reducerPath].queries;
    expect(Object.keys(queriesAfterLogout).length).toBe(0);
    sub.unsubscribe();
  });
});
