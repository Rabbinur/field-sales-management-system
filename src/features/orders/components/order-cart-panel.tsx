"use client";

import React from "react";
import {
  ShoppingCart,
  Trash2,
  Minus,
  Plus,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CartItem } from "@/features/orders/store/cart-slice";
import { DealershipOptionDTO } from "@/features/orders/api/orders-api";
import { OrderValidationResultDTO } from "@/types/orders/order";

interface OrderCartPanelProps {
  dealerships: DealershipOptionDTO[];
  dealershipId: string;
  onSelectDealership: (id: string) => void;
  items: CartItem[];
  notes: string;
  onNotesChange: (notes: string) => void;
  onUpdateQty: (sku: string, qty: number) => void;
  onRemoveItem: (sku: string) => void;
  validationResult: OrderValidationResultDTO | null;
  priceConfirmRequired: boolean;
  onAcceptUpdatedPrices: () => void;
  onValidateCart: () => void;
  onSubmitOrder: () => void;
  isValidating: boolean;
  isSubmitting: boolean;
  submitError: string | null;
}

export function OrderCartPanel({
  dealerships,
  dealershipId,
  onSelectDealership,
  items,
  notes,
  onNotesChange,
  onUpdateQty,
  onRemoveItem,
  validationResult,
  priceConfirmRequired,
  onAcceptUpdatedPrices,
  onValidateCart,
  onSubmitOrder,
  isValidating,
  isSubmitting,
  submitError,
}: OrderCartPanelProps) {
  const estimatedSubtotal = items.reduce(
    (sum, item) => sum + item.displayedUnitPrice * item.quantity,
    0
  );

  const displayTotal = validationResult ? validationResult.grandTotal : estimatedSubtotal;
  const currency = validationResult?.currency || items[0]?.currency || "BDT";

  return (
    <div className="rounded-xl border border-border/70 bg-card p-4 sm:p-5 space-y-5 sticky top-4">
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-5 w-5 text-primary" />
          <h2 className="text-base font-bold text-foreground">Order Summary</h2>
        </div>
        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
          {items.reduce((sum, i) => sum + i.quantity, 0)} units
        </span>
      </div>

      {/* Dealership Selector */}
      <div className="space-y-1.5">
        <label htmlFor="order-dealership-select" className="text-xs font-semibold text-foreground block">
          Assigned Dealership *
        </label>
        <select
          id="order-dealership-select"
          value={dealershipId}
          onChange={(e) => onSelectDealership(e.target.value)}
          className="w-full h-11 rounded-md border border-input bg-background px-3 text-sm font-medium"
        >
          <option value="">Select authorized dealership...</option>
          {dealerships.map((d) => (
            <option key={d.dealershipId} value={d.dealershipId}>
              {d.name} ({d.code})
            </option>
          ))}
        </select>
      </div>

      {/* Cart Items */}
      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          Add products from the catalog to build your regular order.
        </div>
      ) : (
        <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
          {items.map((item) => {
            const validatedLine = validationResult?.items.find((v) => v.sku === item.sku);
            const shortage = validationResult?.stockShortages.find((s) => s.sku === item.sku);

            return (
              <div
                key={item.sku}
                className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-foreground line-clamp-1">
                      {item.name}
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {item.sku} • {currency}{" "}
                      {(validatedLine?.unitPrice ?? item.displayedUnitPrice).toLocaleString()} /{" "}
                      {item.unit}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.sku}`}
                    onClick={() => onRemoveItem(item.sku)}
                    className="text-muted-foreground hover:text-destructive p-1.5"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Decrease quantity for ${item.sku}`}
                      onClick={() => onUpdateQty(item.sku, item.quantity - 1)}
                      className="h-9 w-9 p-0"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <Input
                      type="number"
                      min={1}
                      aria-label={`Quantity for ${item.sku}`}
                      value={item.quantity}
                      onChange={(e) => onUpdateQty(item.sku, parseInt(e.target.value, 10) || 1)}
                      className="h-9 w-16 text-center text-sm font-semibold px-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Increase quantity for ${item.sku}`}
                      onClick={() => onUpdateQty(item.sku, item.quantity + 1)}
                      className="h-9 w-9 p-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="text-sm font-bold text-foreground">
                    {currency}{" "}
                    {(validatedLine?.lineTotal ?? item.displayedUnitPrice * item.quantity).toLocaleString()}
                  </div>
                </div>

                {shortage && (
                  <div className="text-[11px] font-medium text-destructive flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Insufficient stock: requested {shortage.requestedQuantity}, available{" "}
                    {shortage.availableQuantity}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Price Change Warning */}
      {priceConfirmRequired && validationResult && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs text-amber-800 dark:text-amber-300">
          <div className="flex items-start gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Authoritative ERP prices updated. Review & accept before submitting.</span>
          </div>
          {validationResult.priceChanges.map((pc) => (
            <div key={pc.sku} className="pl-6 text-[11px]">
              {pc.sku}: {pc.expectedUnitPrice} → <strong>{pc.authoritativeUnitPrice}</strong>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onAcceptUpdatedPrices}
            className="w-full h-9 border-amber-500/40"
          >
            Accept Updated ERP Prices
          </Button>
        </div>
      )}

      {/* Stock / Validation / Submission Error */}
      {submitError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      {validationResult?.valid && !priceConfirmRequired && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>ERP prices & warehouse stock verified. Ready to submit.</span>
        </div>
      )}

      {/* Notes */}
      <div className="space-y-1.5">
        <label htmlFor="order-notes" className="text-xs font-medium text-muted-foreground block">
          Order Notes (Optional)
        </label>
        <textarea
          id="order-notes"
          rows={2}
          maxLength={500}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Delivery instructions or reference..."
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
        />
      </div>

      {/* Totals */}
      <div className="border-t border-border/60 pt-3 space-y-1.5 text-xs">
        {validationResult && validationResult.totalDiscount > 0 && (
          <>
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span>
                {currency} {validationResult.subtotal.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-emerald-600">
              <span>ERP Discount</span>
              <span>
                -{currency} {validationResult.totalDiscount.toLocaleString()}
              </span>
            </div>
          </>
        )}
        <div className="flex justify-between items-center text-base font-bold text-foreground pt-1">
          <span>Order Total</span>
          <span>
            {currency} {displayTotal.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-2.5">
        <Button
          type="button"
          variant="outline"
          disabled={items.length === 0 || !dealershipId || isValidating || isSubmitting}
          onClick={onValidateCart}
          className="w-full h-11 gap-2"
        >
          <ShieldCheck className="h-4 w-4" />
          {isValidating ? "Checking ERP Prices & Stock..." : "Verify ERP Prices & Stock"}
        </Button>

        <Button
          type="button"
          disabled={
            items.length === 0 ||
            !dealershipId ||
            isSubmitting ||
            isValidating ||
            priceConfirmRequired
          }
          onClick={onSubmitOrder}
          className="w-full h-12 text-sm font-semibold gap-2"
        >
          <Send className="h-4 w-4" />
          {isSubmitting ? "Submitting to ERP..." : "Submit Order"}
        </Button>
      </div>
    </div>
  );
}
