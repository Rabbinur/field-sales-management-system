"use client";

import * as React from "react";
import { Order } from "@/types";
import { formatCurrency } from "@/lib/utils";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/ui/empty-state";

interface OperationalTableMobileProps {
  orders: Order[];
  onSelectOrder: (order: Order) => void;
  onReset: () => void;
}

export function OperationalTableMobile({
  orders,
  onSelectOrder,
  onReset,
}: OperationalTableMobileProps) {
  return (
    <div className="md:hidden divide-y divide-border">
      {orders.length > 0 ? (
        orders.map((order) => (
          <div
            key={order.id}
            onClick={() => onSelectOrder(order)}
            className="p-4 space-y-2.5 active:bg-slate-50 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-slate-900">
                {order.orderNumber}
              </span>
              <StatusBadge status={order.status} />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-800">
                {order.retailerName}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {order.retailerAddress}
              </p>
            </div>
            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
              <span className="text-[11px] text-muted-foreground">
                SR: <span className="text-slate-700 font-medium">{order.srName}</span>
              </span>
              <span className="font-mono font-bold text-primary">
                {formatCurrency(order.total)}
              </span>
            </div>
          </div>
        ))
      ) : (
        <div className="p-6">
          <EmptyState
            title="No matching orders"
            description="Adjust your search filters."
            actionLabel="Reset Filters"
            onAction={onReset}
          />
        </div>
      )}
    </div>
  );
}
