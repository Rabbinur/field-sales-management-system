"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { useGetAuthorizedDealershipsQuery } from "@/features/orders/api/orders-api";
import { OrderCatalogPicker } from "@/features/orders/components/order-catalog-picker";
import { useCreatePreOrderMutation } from "@/features/pre-orders/api/pre-orders-api";
import {
  addPreOrderItem,
  clearPreOrderCart,
  removePreOrderItem,
  setExpectedAvailabilityDate,
  setPreOrderDealershipId,
  setPreOrderNotes,
  updatePreOrderItemQty,
} from "@/features/pre-orders/store/pre-order-cart-slice";
import { CatalogProductDTO } from "@/types/catalog/product";
import { PreOrderCartPanel } from "./pre-order-cart-panel";

interface PreOrderCreateViewProps {
  businessId: string;
  source?: "WEB_PORTAL" | "SR_MOBILE";
}

export function PreOrderCreateView({
  businessId,
  source = "WEB_PORTAL",
}: PreOrderCreateViewProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const cart = useAppSelector((state) => state.preOrderCart);

  const { data: dealershipsRes } = useGetAuthorizedDealershipsQuery();
  const [createPreOrder, { isLoading: isSubmitting }] = useCreatePreOrderMutation();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dealerships = dealershipsRes?.data || [];

  useEffect(() => {
    if (!cart.dealershipId && dealerships.length === 1) {
      dispatch(setPreOrderDealershipId(dealerships[0].dealershipId));
    }
  }, [cart.dealershipId, dealerships, dispatch]);

  const handleAddProduct = (product: CatalogProductDTO, qty: number) => {
    setErrorMsg(null);
    dispatch(
      addPreOrderItem({
        sku: product.sku,
        productName: product.name,
        unit: product.unit,
        requestedQuantity: qty,
        unitPrice: product.basePrice,
        currency: product.currency || "BDT",
      })
    );
  };

  const handleCreate = async (submitImmediately: boolean) => {
    if (!cart.dealershipId || cart.items.length === 0 || isSubmitting) return;
    setErrorMsg(null);
    const idempotencyKey = `pre-order:${businessId}:${cart.dealershipId}:${cart.draftUuid}`;

    try {
      const res = await createPreOrder({
        dealershipId: cart.dealershipId,
        items: cart.items.map((i) => ({
          sku: i.sku,
          requestedQuantity: i.requestedQuantity,
        })),
        notes: cart.notes.trim() || undefined,
        expectedAvailabilityDate: cart.expectedAvailabilityDate || undefined,
        submitImmediately,
        source,
        idempotencyKey,
      }).unwrap();

      dispatch(clearPreOrderCart());
      router.push(`/pre-orders/${res.data.id}`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "data" in err
          ? (err as { data?: { error?: string } }).data?.error || "Failed to create pre-order."
          : "Failed to create pre-order.";
      setErrorMsg(msg);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center gap-3 pb-4 border-b border-border/60">
        <Link
          href="/pre-orders"
          className="h-9 w-9 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Create Pre-Order</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Request advance demand for out-of-stock or replenishment catalog items
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8">
          <OrderCatalogPicker
            cartItems={cart.items.map((i) => ({
              sku: i.sku,
              name: i.productName,
              unit: i.unit,
              quantity: i.requestedQuantity,
              displayedUnitPrice: i.unitPrice,
              currency: i.currency,
            }))}
            onAddProduct={handleAddProduct}
          />
        </div>

        <div className="lg:col-span-5 xl:col-span-4">
          <PreOrderCartPanel
            dealerships={dealerships}
            dealershipId={cart.dealershipId}
            onSelectDealership={(id) => dispatch(setPreOrderDealershipId(id))}
            items={cart.items}
            notes={cart.notes}
            onNotesChange={(val) => dispatch(setPreOrderNotes(val))}
            expectedAvailabilityDate={cart.expectedAvailabilityDate}
            onExpectedDateChange={(val) => dispatch(setExpectedAvailabilityDate(val))}
            onUpdateQty={(sku, qty) =>
              dispatch(updatePreOrderItemQty({ sku, requestedQuantity: qty }))
            }
            onRemoveItem={(sku) => dispatch(removePreOrderItem(sku))}
            onSaveDraft={() => handleCreate(false)}
            onSubmitPreOrder={() => handleCreate(true)}
            isSubmitting={isSubmitting}
            errorMsg={errorMsg}
          />
        </div>
      </div>
    </div>
  );
}
