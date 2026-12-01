"use client";

import React from "react";
import { Clock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { CustomOrderDTO } from "@/types/custom-orders/custom-order";
import { CustomOrderStatusBadge, ValidationCertaintyBadge } from "./custom-order-badges";

interface CustomOrderSpecsTimelineProps {
  ord: CustomOrderDTO;
  isAdmin: boolean;
  isTerminal: boolean;
  confirmedPrice: string;
  onConfirmedPriceChange: (val: string) => void;
}

export function CustomOrderSpecsTimeline({
  ord,
  isAdmin,
  isTerminal,
  confirmedPrice,
  onConfirmedPriceChange,
}: CustomOrderSpecsTimelineProps) {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-2 text-xs">
          <h3 className="text-sm font-bold">{ord.title}</h3>
          <p className="text-muted-foreground">{ord.description}</p>
          <div className="pt-2 border-t border-border/50">
            <span className="font-semibold block mb-1">Specifications:</span>
            <p className="whitespace-pre-wrap text-foreground">{ord.specifications}</p>
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Quantity</span>
            <span className="font-bold">
              {ord.requestedQuantity} {ord.unit}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Pricing Certainty</span>
            <span className="font-semibold">{ord.pricingStatus}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Estimated Total</span>
            <span>
              {ord.estimatedTotal !== null && ord.estimatedTotal !== undefined
                ? `${ord.currency} ${ord.estimatedTotal.toLocaleString()}`
                : "Not Priced"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Confirmed Total</span>
            <span className="font-bold">
              {ord.confirmedTotal !== null && ord.confirmedTotal !== undefined
                ? `${ord.currency} ${ord.confirmedTotal.toLocaleString()}`
                : "Pending Confirmation"}
            </span>
          </div>
          {isAdmin && !isTerminal && (
            <div className="pt-2 border-t border-border/50 flex items-center gap-2">
              <Input
                type="number"
                min={0}
                value={confirmedPrice}
                onChange={(e) => onConfirmedPriceChange(e.target.value)}
                placeholder="Confirmed unit price (BDT)"
                className="h-8 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Clock className="h-4 w-4 text-primary" /> Audit & Status Timeline
        </div>
        <div className="space-y-3">
          {ord.statusHistory.map((evt, idx) => (
            <div key={idx} className="border-l-2 border-primary/30 pl-3 py-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <CustomOrderStatusBadge status={evt.status} />
                <ValidationCertaintyBadge certainty={evt.validationCertainty} />
                <span className="font-medium">{evt.actorName}</span>
                <span className="text-muted-foreground">
                  {new Date(evt.timestamp).toLocaleString()}
                </span>
              </div>
              <p className="mt-1">{evt.note}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
