"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  addCartItem,
  clearCart,
  removeCartItem,
  setCartNotes,
  setDealershipId,
  syncDisplayedPrices,
  updateCartItemQuantity,
} from "@/features/orders/store/cart-slice";
import {
  useCreateOrderMutation,
  useGetAuthorizedDealershipsQuery,
  useValidateOrderCartMutation,
} from "@/features/orders/api/orders-api";
import { CatalogProductDTO } from "@/types/catalog/product";
import { OrderValidationResultDTO } from "@/types/orders/order";
import { OrderCatalogPicker } from "./order-catalog-picker";
import { OrderCartPanel } from "./order-cart-panel";

interface OrderCreateViewProps {
  businessId: string;
  source?: "WEB_PORTAL" | "SR_MOBILE";
}

export function OrderCreateView({
  businessId,
  source = "WEB_PORTAL",
}: OrderCreateViewProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const cart = useAppSelector((state) => state.orderCart);

  const { data: dealershipsRes } = useGetAuthorizedDealershipsQuery();
  const [validateCart, { isLoading: isValidating }] = useValidateOrderCartMutation();
  const [createOrder, { isLoading: isSubmitting }] = useCreateOrderMutation();

  const [validationResult, setValidationResult] = useState<OrderValidationResultDTO | null>(null);
  const [priceConfirmRequired, setPriceConfirmRequired] = useState(false);
  const [confirmPriceUpdate, setConfirmPriceUpdate] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const dealerships = dealershipsRes?.data || [];

  // Auto-select single authorized dealership if none selected
  useEffect(() => {
    if (!cart.dealershipId && dealerships.length === 1) {
      dispatch(setDealershipId(dealerships[0].dealershipId));
    }
  }, [cart.dealershipId, dealerships, dispatch]);

  const handleAddProduct = (product: CatalogProductDTO, qty: number) => {
    setValidationResult(null);
    setPriceConfirmRequired(false);
    setSubmitError(null);
    dispatch(
      addCartItem({
        sku: product.sku,
        name: product.name,
        unit: product.unit,
        quantity: qty,
        displayedUnitPrice: product.basePrice,
        currency: product.currency || "BDT",
      })
    );
  };

  const handleValidateCart = async () => {
    if (!cart.dealershipId || cart.items.length === 0) return;
    setSubmitError(null);
    try {
      const res = await validateCart({
        dealershipId: cart.dealershipId,
        items: cart.items.map((i) => ({
          sku: i.sku,
          quantity: i.quantity,
          expectedUnitPrice: i.displayedUnitPrice,
        })),
      }).unwrap();

      setValidationResult(res.data);
      if (res.data.priceChanges.length > 0) {
        setPriceConfirmRequired(true);
      } else {
        setPriceConfirmRequired(false);
      }
      if (!res.data.valid && res.data.errors.length > 0) {
        setSubmitError(res.data.errors[0]);
      }
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "data" in err
          ? (err as { data?: { error?: string } }).data?.error || "Validation failed."
          : "Unable to verify ERP prices and stock.";
      setSubmitError(msg);
    }
  };

  const handleAcceptUpdatedPrices = () => {
    if (!validationResult) return;
    dispatch(
      syncDisplayedPrices(
        validationResult.items.map((item) => ({
          sku: item.sku,
          effectiveUnitPrice:
            item.quantity > 0 ? Math.round((item.lineTotal / item.quantity) * 100) / 100 : item.unitPrice,
        }))
      )
    );
    setPriceConfirmRequired(false);
    setConfirmPriceUpdate(true);
  };

  const handleSubmitOrder = async () => {
    if (!cart.dealershipId || cart.items.length === 0 || isSubmitting) return;
    setSubmitError(null);

    const idempotencyKey = `field-sales:${businessId}:${cart.dealershipId}:${cart.draftUuid}`;
    const expectedTotalAmount =
      validationResult?.grandTotal ??
      cart.items.reduce((sum, i) => sum + i.displayedUnitPrice * i.quantity, 0);

    try {
      const res = await createOrder({
        dealershipId: cart.dealershipId,
        items: cart.items.map((i) => ({
          sku: i.sku,
          quantity: i.quantity,
          expectedUnitPrice: i.displayedUnitPrice,
        })),
        notes: cart.notes.trim() || undefined,
        source,
        idempotencyKey,
        expectedTotalAmount,
        confirmPriceUpdate,
      }).unwrap();

      dispatch(clearCart());
      router.push(`/orders/${res.data.id}`);
    } catch (err: unknown) {
      const errObj = err as { status?: number; data?: { error?: string; details?: { code?: string; validation?: OrderValidationResultDTO } } };
      if (errObj?.status === 409 && errObj?.data?.details?.code === "PRICE_CHANGED" && errObj.data.details.validation) {
        setValidationResult(errObj.data.details.validation);
        setPriceConfirmRequired(true);
        setSubmitError(errObj.data.error || "ERP prices changed. Review and accept updated prices.");
        return;
      }
      setSubmitError(errObj?.data?.error || "Failed to submit order.");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center gap-3 pb-4 border-b border-border/60">
        <Link
          href="/orders"
          className="h-9 w-9 rounded-lg border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Create Regular Order</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Select authorized dealership, add catalog items, verify ERP prices & stock, and submit
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8">
          <OrderCatalogPicker cartItems={cart.items} onAddProduct={handleAddProduct} />
        </div>
        <div className="lg:col-span-5 xl:col-span-4">
          <OrderCartPanel
            dealerships={dealerships}
            dealershipId={cart.dealershipId}
            onSelectDealership={(id) => {
              dispatch(setDealershipId(id));
              setValidationResult(null);
            }}
            items={cart.items}
            notes={cart.notes}
            onNotesChange={(val) => dispatch(setCartNotes(val))}
            onUpdateQty={(sku, qty) => {
              dispatch(updateCartItemQuantity({ sku, quantity: qty }));
              setValidationResult(null);
            }}
            onRemoveItem={(sku) => {
              dispatch(removeCartItem(sku));
              setValidationResult(null);
            }}
            validationResult={validationResult}
            priceConfirmRequired={priceConfirmRequired}
            onAcceptUpdatedPrices={handleAcceptUpdatedPrices}
            onValidateCart={handleValidateCart}
            onSubmitOrder={handleSubmitOrder}
            isValidating={isValidating}
            isSubmitting={isSubmitting}
            submitError={submitError}
          />
        </div>
      </div>
    </div>
  );
}
