import { describe, it, expect } from "vitest";
import { makeStore } from "@/store";
import { baseApi } from "@/lib/api/base-api";
import {
  preOrdersApi,
  useGetPreOrdersQuery,
  useGetPreOrderByIdQuery,
  useGetPreOrderSummaryQuery,
  useCreatePreOrderMutation,
  useUpdatePreOrderMutation,
  useSubmitPreOrderMutation,
  useConfirmPreOrderMutation,
  useRejectPreOrderMutation,
  useCancelPreOrderMutation,
} from "@/features/pre-orders/api/pre-orders-api";
import {
  setPreOrderDealershipId,
  addPreOrderItem,
  updatePreOrderItemQty,
  removePreOrderItem,
  clearPreOrderCart,
} from "@/features/pre-orders/store/pre-order-cart-slice";

describe("Phase 8: Pre-Orders RTK Query & Cart Slice Integration", () => {
  it("injects pre-order endpoints into shared baseApi instance", () => {
    expect(baseApi.reducerPath).toBe("api");
    expect(preOrdersApi.endpoints.getPreOrders).toBeDefined();
    expect(preOrdersApi.endpoints.getPreOrderById).toBeDefined();
    expect(preOrdersApi.endpoints.getPreOrderSummary).toBeDefined();
    expect(preOrdersApi.endpoints.createPreOrder).toBeDefined();
    expect(preOrdersApi.endpoints.updatePreOrder).toBeDefined();
    expect(preOrdersApi.endpoints.submitPreOrder).toBeDefined();
    expect(preOrdersApi.endpoints.confirmPreOrder).toBeDefined();
    expect(preOrdersApi.endpoints.rejectPreOrder).toBeDefined();
    expect(preOrdersApi.endpoints.cancelPreOrder).toBeDefined();
  });

  it("exports all RTK Query pre-order hooks", () => {
    expect(useGetPreOrdersQuery).toBeDefined();
    expect(useGetPreOrderByIdQuery).toBeDefined();
    expect(useGetPreOrderSummaryQuery).toBeDefined();
    expect(useCreatePreOrderMutation).toBeDefined();
    expect(useUpdatePreOrderMutation).toBeDefined();
    expect(useSubmitPreOrderMutation).toBeDefined();
    expect(useConfirmPreOrderMutation).toBeDefined();
    expect(useRejectPreOrderMutation).toBeDefined();
    expect(useCancelPreOrderMutation).toBeDefined();
  });

  it("manages temporary preOrderCart state cleanly in Redux store", () => {
    const store = makeStore();
    expect(store.getState().preOrderCart.items).toHaveLength(0);

    store.dispatch(setPreOrderDealershipId("dlr-1"));
    store.dispatch(
      addPreOrderItem({
        sku: "SKU-OIL-5L",
        productName: "Soyabean Oil 5L",
        unit: "Bottle",
        requestedQuantity: 5,
        unitPrice: 850,
        currency: "BDT",
      })
    );
    expect(store.getState().preOrderCart.items).toHaveLength(1);
    expect(store.getState().preOrderCart.items[0].requestedQuantity).toBe(5);

    store.dispatch(updatePreOrderItemQty({ sku: "SKU-OIL-5L", requestedQuantity: 10 }));
    expect(store.getState().preOrderCart.items[0].requestedQuantity).toBe(10);

    store.dispatch(removePreOrderItem("SKU-OIL-5L"));
    expect(store.getState().preOrderCart.items).toHaveLength(0);

    store.dispatch(clearPreOrderCart());
    expect(store.getState().preOrderCart.notes).toBe("");
  });
});
