"use client";

import * as React from "react";
import type { OfflineOrderDraftDoc, OfflineOutletDoc, OfflineProductDoc } from "@/types/offline";
import { captureOfflineOrder } from "@/lib/offline/operations/field-actions";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ShoppingBag, CheckCircle2, AlertCircle, Plus, Minus } from "lucide-react";

type OrderTab = "REGULAR_ORDER" | "PRE_ORDER" | "CUSTOM_ORDER";

export default function SrOrdersPage() {
  const { db, user, businessId, isReady, triggerSync } = useOfflineSync();
  const [orderKind, setOrderKind] = React.useState<OrderTab>("REGULAR_ORDER");
  const [outlets, setOutlets] = React.useState<OfflineOutletDoc[]>([]);
  const [products, setProducts] = React.useState<OfflineProductDoc[]>([]);
  const [drafts, setDrafts] = React.useState<OfflineOrderDraftDoc[]>([]);
  const [selectedOutletId, setSelectedOutletId] = React.useState("");
  const [productSearch, setProductSearch] = React.useState("");
  const [quantities, setQuantities] = React.useState<Record<string, number>>({});
  const [customTitle, setCustomTitle] = React.useState("");
  const [customSpec, setCustomSpec] = React.useState("");
  const [customQty, setCustomQty] = React.useState("1");
  const [notes, setNotes] = React.useState("");
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    if (!db || !isReady) return;
    const subs = [
      db.outlets.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
        const list = docs.map((d) => d.toJSON() as OfflineOutletDoc);
        setOutlets(list);
        if (list.length > 0) setSelectedOutletId((prev) => prev || list[0].outletId);
      }),
      db.products.find({ selector: { isDeleted: false } }).$.subscribe((docs) => {
        setProducts(docs.map((d) => d.toJSON() as OfflineProductDoc));
      }),
      db.order_drafts.find({ selector: { userId: user.id } }).$.subscribe((docs) => {
        setDrafts(
          docs
            .map((d) => d.toJSON() as OfflineOrderDraftDoc)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      }),
    ];
    return () => subs.forEach((s) => s.unsubscribe());
  }, [db, isReady, user.id]);

  const selectedOutlet = outlets.find((o) => o.outletId === selectedOutletId) || outlets[0];

  const handleCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !selectedOutlet) {
      setError("Select an outlet before capturing an order.");
      return;
    }
    setError(null);
    setMessage(null);
    setIsSaving(true);

    try {
      const items = products
        .filter((p) => (quantities[p.sku] || 0) > 0)
        .map((p) => ({
          sku: p.sku,
          name: p.name,
          quantity: quantities[p.sku],
          unitPriceSnapshot: p.basePrice,
        }));

      if (orderKind !== "CUSTOM_ORDER" && items.length === 0) {
        throw new Error("Add at least one product quantity.");
      }
      if (orderKind === "CUSTOM_ORDER" && !customTitle.trim()) {
        throw new Error("Enter a custom request title.");
      }

      const saved = await captureOfflineOrder(db, {
        userId: user.id,
        businessId,
        dealershipId: selectedOutlet.dealershipId,
        orderKind,
        outletId: selectedOutlet.outletId,
        outletName: selectedOutlet.name,
        items,
        title: customTitle.trim(),
        customSpecSummary: customSpec.trim(),
        requestedQuantity: Math.max(1, Number(customQty) || 1),
        notes: notes.trim(),
        submitImmediately: orderKind !== "PRE_ORDER",
      });

      setQuantities({});
      setCustomTitle("");
      setCustomSpec("");
      setNotes("");
      setMessage(
        orderKind === "REGULAR_ORDER"
          ? `Saved locally (${saved.clientOrderUuid.slice(0, 8)}). ERP price/stock will validate on sync.`
          : `Saved locally (${saved.clientOrderUuid.slice(0, 8)}) and queued for sync.`
      );
      void triggerSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to capture order.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-blue-400" />
          Offline Order Capture
        </h2>
        <p className="text-xs text-slate-400">
          Capture Regular Orders, Pre-Order Drafts, or Custom Requests offline.
        </p>
      </div>

      <div className="grid grid-cols-3 bg-slate-900 p-1 rounded-xl border border-slate-800 text-[11px]">
        {(
          [
            { id: "REGULAR_ORDER", label: "Regular" },
            { id: "PRE_ORDER", label: "Pre-Order" },
            { id: "CUSTOM_ORDER", label: "Custom" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setOrderKind(tab.id)}
            className={`py-2 rounded-lg font-semibold transition-colors ${
              orderKind === tab.id ? "bg-blue-600 text-white" : "text-slate-400"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleCapture} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        {message && (
          <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{message}</span>
          </div>
        )}
        {error && (
          <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="text-[11px] font-semibold text-slate-400 uppercase block mb-1">Outlet</label>
          <select
            value={selectedOutletId}
            onChange={(e) => setSelectedOutletId(e.target.value)}
            className="w-full h-11 bg-slate-950 border border-slate-800 rounded-xl px-3 text-xs text-slate-200"
          >
            {outlets.map((o) => (
              <option key={o.outletId} value={o.outletId}>
                {o.name} ({o.outletCode})
              </option>
            ))}
          </select>
        </div>

        {orderKind === "CUSTOM_ORDER" ? (
          <div className="space-y-2.5">
            <Input
              placeholder="Custom order title *"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              className="h-11 bg-slate-950 border-slate-800 text-xs"
            />
            <Input
              placeholder="Specifications / dimensions / notes"
              value={customSpec}
              onChange={(e) => setCustomSpec(e.target.value)}
              className="h-11 bg-slate-950 border-slate-800 text-xs"
            />
            <Input
              type="number"
              min={1}
              placeholder="Quantity"
              value={customQty}
              onChange={(e) => setCustomQty(e.target.value)}
              className="h-11 bg-slate-950 border-slate-800 text-xs"
            />
          </div>
        ) : (
          <div className="space-y-2">
            <Input
              placeholder="Search product by name or SKU..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              data-testid="sr-order-product-search"
              className="h-9 bg-slate-950 border-slate-800 text-xs"
            />
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {products
              .filter((p) => {
                const q = productSearch.trim().toLowerCase();
                if (!q) return true;
                return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
              })
              .map((p) => {
              const qty = quantities[p.sku] || 0;
              return (
                <div
                  key={p.sku}
                  className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{p.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {p.sku} • ৳{p.basePrice.toFixed(2)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-8 w-8 border-slate-700"
                      onClick={() =>
                        setQuantities((prev) => ({ ...prev, [p.sku]: Math.max(0, qty - 1) }))
                      }
                    >
                      <Minus className="w-3 h-3" />
                    </Button>
                    <span className="w-7 text-center text-xs font-bold text-white">{qty}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-8 w-8 border-slate-700"
                      onClick={() => setQuantities((prev) => ({ ...prev, [p.sku]: qty + 1 }))}
                    >
                      <Plus className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )}

        <Input
          placeholder="Order notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="h-10 bg-slate-950 border-slate-800 text-xs"
        />

        <div className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
          {orderKind === "REGULAR_ORDER"
            ? "Offline Regular Orders store your intent locally; authoritative ERP price & stock are verified on sync."
            : orderKind === "PRE_ORDER"
            ? "Pre-Orders are saved as local drafts and remain independent of ERP submission."
            : "Custom Orders preserve degraded-mode status until validated."}
        </div>

        <Button type="submit" disabled={isSaving} className="w-full h-11 bg-blue-600 hover:bg-blue-700 rounded-xl text-xs font-semibold">
          {isSaving ? "Saving Offline..." : "Save & Queue Order"}
        </Button>
      </form>

      {drafts.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Captured Orders ({drafts.length})
          </h3>
          {drafts.slice(0, 10).map((d) => (
            <div key={d.clientOrderUuid} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">{d.outletName || "Order"}</span>
                <Badge variant="outline" className="text-[10px]">
                  {d.syncStatus}
                </Badge>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>{d.orderKind.replace("_", " ")}</span>
                <span>{d.serverOrderNumber || d.erpValidationStatus}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
