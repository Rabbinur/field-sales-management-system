import { describe, it, expect } from "vitest";
import { makeStore } from "@/store";
import { baseApi } from "@/lib/api/base-api";
import {
  ordersApi,
  useGetOrdersQuery,
  useGetOrderByIdQuery,
  useGetOrderStatusQuery,
  useGetOrderSummaryQuery,
  useGetAuthorizedDealershipsQuery,
  useValidateOrderCartMutation,
  useCreateOrderMutation,
  useRetryOrderMutation,
} from "@/features/orders/api/orders-api";
import {
  setDealershipId,
  addCartItem,
  updateCartItemQuantity,
  syncDisplayedPrices,
  removeCartItem,
  clearCart,
} from "@/features/orders/store/cart-slice";

describe("Phase 7: Orders RTK Query & Cart Slice Integration", () => {
  it("injects order endpoints into shared baseApi instance", () => {
    expect(baseApi.reducerPath).toBe("api");
    expect(ordersApi.endpoints.getOrders).toBeDefined();
    expect(ordersApi.endpoints.getOrderById).toBeDefined();
    expect(ordersApi.endpoints.getOrderStatus).toBeDefined();
    expect(ordersApi.endpoints.getOrderSummary).toBeDefined();
    expect(ordersApi.endpoints.validateOrderCart).toBeDefined();
    expect(ordersApi.endpoints.createOrder).toBeDefined();
    expect(ordersApi.endpoints.retryOrder).toBeDefined();
  });

  it("exports all RTK Query order hooks", () => {
    expect(useGetOrdersQuery).toBeDefined();
    expect(useGetOrderByIdQuery).toBeDefined();
    expect(useGetOrderStatusQuery).toBeDefined();
    expect(useGetOrderSummaryQuery).toBeDefined();
    expect(useGetAuthorizedDealershipsQuery).toBeDefined();
    expect(useValidateOrderCartMutation).toBeDefined();
    expect(useCreateOrderMutation).toBeDefined();
    expect(useRetryOrderMutation).toBeDefined();
  });

  it("manages temporary orderCart state cleanly in Redux store", () => {
    const store = makeStore();
    expect(store.getState().orderCart.items).toHaveLength(0);

    store.dispatch(setDealershipId("dlr-1"));
    store.dispatch(
      addCartItem({
        sku: "SKU-OIL-5L",
        name: "Soyabean Oil 5L",
        unit: "Bottle",
        quantity: 2,
        displayedUnitPrice: 850,
        currency: "BDT",
      })
    );
    expect(store.getState().orderCart.items).toHaveLength(1);
    expect(store.getState().orderCart.items[0].quantity).toBe(2);

    store.dispatch(updateCartItemQuantity({ sku: "SKU-OIL-5L", quantity: 5 }));
    expect(store.getState().orderCart.items[0].quantity).toBe(5);

    store.dispatch(syncDisplayedPrices([{ sku: "SKU-OIL-5L", effectiveUnitPrice: 840 }]));
    expect(store.getState().orderCart.items[0].displayedUnitPrice).toBe(840);

    store.dispatch(removeCartItem("SKU-OIL-5L"));
    expect(store.getState().orderCart.items).toHaveLength(0);

    store.dispatch(clearCart());
    expect(store.getState().orderCart.notes).toBe("");
  });
});
