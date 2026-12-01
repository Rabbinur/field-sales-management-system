"use client";

import React from "react";
import { ShoppingCart, Trash2, Minus, Plus, Save, Send, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DealershipOptionDTO } from "@/features/orders/api/orders-api";
import { PreOrderCartItem } from "@/features/pre-orders/store/pre-order-cart-slice";

interface PreOrderCartPanelProps {
  dealerships: DealershipOptionDTO[];
  dealershipId: string;
  onSelectDealership: (id: string) => void;
  items: PreOrderCartItem[];
  notes: string;
  onNotesChange: (notes: string) => void;
  expectedAvailabilityDate: string;
  onExpectedDateChange: (val: string) => void;
  onUpdateQty: (sku: string, qty: number) => void;
  onRemoveItem: (sku: string) => void;
  onSaveDraft: () => void;
  onSubmitPreOrder: () => void;
  isSubmitting: boolean;
  errorMsg: string | null;
}

export function PreOrderCartPanel({
  dealerships,
  dealershipId,
  onSelectDealership,
  items,
  notes,
  onNotesChange,
  expectedAvailabilityDate,
  onExpectedDateChange,
  onUpdateQty,
  onRemoveItem,
  onSaveDraft,
  onSubmitPreOrder,
  isSubmitting,
  errorMsg,
}: PreOrderCartPanelProps) {
  const estimatedTotal = items.reduce((s, i) => s + i.unitPrice * i.requestedQuantity, 0);
  const currency = items[0]?.currency || "BDT";

  return (
    <div className="rounded-xl border border-border/70 bg-card p-4 sm:p-5 space-y-4 sticky top-4">
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-5 w-5 text-primary" />
          <h2 className="text-base font-bold text-foreground">Pre-Order Request</h2>
        </div>
        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
          {items.reduce((s, i) => s + i.requestedQuantity, 0)} units
        </span>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="pre-order-dealership" className="text-xs font-semibold block">
          Assigned Dealership *
        </label>
        <select
          id="pre-order-dealership"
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

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          Add products from the catalog to request advance demand.
        </div>
      ) : (
        <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.sku}
              className="rounded-lg border border-border/60 bg-muted/20 p-3 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold line-clamp-1">{item.productName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {item.sku} • {currency} {item.unitPrice.toLocaleString()} / {item.unit}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${item.sku}`}
                  onClick={() => onRemoveItem(item.sku)}
                  className="text-muted-foreground hover:text-destructive p-1"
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
                    onClick={() => onUpdateQty(item.sku, item.requestedQuantity - 1)}
                    className="h-9 w-9 p-0"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <Input
                    type="number"
                    min={1}
                    value={item.requestedQuantity}
                    onChange={(e) => onUpdateQty(item.sku, parseInt(e.target.value, 10) || 1)}
                    className="h-9 w-16 text-center text-sm font-semibold px-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onUpdateQty(item.sku, item.requestedQuantity + 1)}
                    className="h-9 w-9 p-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="text-sm font-bold">
                  {currency} {(item.unitPrice * item.requestedQuantity).toLocaleString()}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="pre-order-expected-date" className="text-xs font-medium text-muted-foreground block">
          Requested / Expected Date (Optional)
        </label>
        <Input
          id="pre-order-expected-date"
          type="date"
          value={expectedAvailabilityDate}
          onChange={(e) => onExpectedDateChange(e.target.value)}
          className="h-10 text-xs"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="pre-order-notes" className="text-xs font-medium text-muted-foreground block">
          Notes (Optional)
        </label>
        <textarea
          id="pre-order-notes"
          rows={2}
          maxLength={500}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Reason for advance demand or shipment preference..."
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
        />
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="border-t border-border/60 pt-3 flex justify-between items-center text-base font-bold">
        <span>Estimated Total</span>
        <span>
          {currency} {estimatedTotal.toLocaleString()}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="outline"
          disabled={items.length === 0 || !dealershipId || isSubmitting}
          onClick={onSaveDraft}
          className="h-11 gap-1.5 text-xs"
        >
          <Save className="h-4 w-4" />
          Save Draft
        </Button>

        <Button
          type="button"
          disabled={items.length === 0 || !dealershipId || isSubmitting}
          onClick={onSubmitPreOrder}
          className="h-11 gap-1.5 text-xs font-semibold"
        >
          <Send className="h-4 w-4" />
          {isSubmitting ? "Submitting..." : "Submit Pre-Order"}
        </Button>
      </div>
    </div>
  );
}
