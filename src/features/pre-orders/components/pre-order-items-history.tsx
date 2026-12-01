"use client";

import React from "react";
import { Clock } from "lucide-react";
import { PreOrderDTO } from "@/types/pre-orders/pre-order";
import { PreOrderStatusBadge } from "./pre-order-status-badge";

export function PreOrderItemsAndHistory({ po }: { po: PreOrderDTO }) {
  return (
    <>
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 font-semibold text-sm">
          Requested Items ({po.items.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/40 text-xs text-muted-foreground uppercase border-b border-border/60">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3 text-right">Requested Qty</th>
                <th className="px-4 py-3 text-right">Unit Price</th>
                <th className="px-4 py-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {po.items.map((item) => (
                <tr key={item.sku}>
                  <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                  <td className="px-4 py-3 font-medium">
                    {item.productName}{" "}
                    <span className="text-xs text-muted-foreground">({item.unit})</span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{item.requestedQuantity}</td>
                  <td className="px-4 py-3 text-right">
                    {po.currency} {item.unitPrice.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right font-bold">
                    {po.currency} {item.lineTotal.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-border/60 bg-muted/20 flex justify-end text-base font-bold">
          Total: {po.currency} {po.totalAmount.toLocaleString()}
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Clock className="h-4 w-4 text-primary" /> Status History
        </div>
        <div className="space-y-3">
          {po.statusHistory.map((evt, idx) => (
            <div key={idx} className="border-l-2 border-primary/30 pl-3 py-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <PreOrderStatusBadge status={evt.status} />
                <span className="font-medium">{evt.actorName}</span>
                <span className="text-muted-foreground">
                  {new Date(evt.timestamp).toLocaleString()}
                </span>
              </div>
              <p className="mt-1 text-foreground">{evt.note}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
