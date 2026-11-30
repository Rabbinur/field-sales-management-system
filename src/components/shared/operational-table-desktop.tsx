"use client";

import * as React from "react";
import { ArrowUpDown, ArrowUp, ArrowDown, Eye } from "lucide-react";
import { Order } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { StatusBadge, ERPSyncBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export type SortField = "orderNumber" | "retailerName" | "total" | "createdAt";
export type SortOrder = "asc" | "desc";

interface OperationalTableDesktopProps {
  orders: Order[];
  onSelectOrder: (order: Order) => void;
  sortField: SortField;
  sortOrder: SortOrder;
  onSort: (field: SortField) => void;
  onReset: () => void;
}

export function OperationalTableDesktop({
  orders,
  onSelectOrder,
  sortField,
  sortOrder,
  onSort,
  onReset,
}: OperationalTableDesktopProps) {
  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="ml-1 h-3 w-3 text-slate-400 group-hover:text-slate-700" />;
    }
    return sortOrder === "asc" ? (
      <ArrowUp className="ml-1 h-3.5 w-3.5 text-primary font-bold" />
    ) : (
      <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary font-bold" />
    );
  };

  return (
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-slate-50/80 border-b border-border text-slate-500 uppercase tracking-wider font-semibold">
          <tr>
            <th
              className="py-3 px-4 text-left cursor-pointer select-none hover:bg-slate-100/60 transition-colors group"
              onClick={() => onSort("orderNumber")}
            >
              <div className="inline-flex items-center">
                <span>Order Number</span>
                {renderSortIcon("orderNumber")}
              </div>
            </th>
            <th
              className="py-3 px-4 text-left cursor-pointer select-none hover:bg-slate-100/60 transition-colors group"
              onClick={() => onSort("retailerName")}
            >
              <div className="inline-flex items-center">
                <span>Retailer & Location</span>
                {renderSortIcon("retailerName")}
              </div>
            </th>
            <th className="py-3 px-4 text-left">Assigned SR</th>
            <th className="py-3 px-4 text-left">Status</th>
            <th className="py-3 px-4 text-left">ERP Sync</th>
            <th
              className="py-3 px-4 text-right cursor-pointer select-none hover:bg-slate-100/60 transition-colors group"
              onClick={() => onSort("total")}
            >
              <div className="inline-flex items-center justify-end w-full">
                <span>Amount (BDT)</span>
                {renderSortIcon("total")}
              </div>
            </th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.length > 0 ? (
            orders.map((order) => (
              <tr
                key={order.id}
                onClick={() => onSelectOrder(order)}
                className="hover:bg-blue-50/40 cursor-pointer transition-colors group"
              >
                <td className="py-3 px-4 font-mono font-semibold text-slate-900 group-hover:text-primary">
                  {order.orderNumber}
                  <div className="text-[10px] font-normal text-muted-foreground font-sans">
                    {formatDateTime(order.createdAt)}
                  </div>
                </td>
                <td className="py-3 px-4">
                  <p className="font-semibold text-slate-800">{order.retailerName}</p>
                  <p className="text-[11px] text-muted-foreground truncate max-w-xs">
                    {order.retailerAddress}
                  </p>
                </td>
                <td className="py-3 px-4">
                  <p className="font-medium text-slate-800">{order.srName}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {order.dealershipName}
                  </p>
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={order.status} />
                </td>
                <td className="py-3 px-4">
                  <ERPSyncBadge status={order.erpSyncStatus} />
                </td>
                <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900">
                  {formatCurrency(order.total)}
                </td>
                <td className="py-3 px-4 text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 opacity-80 group-hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectOrder(order);
                    }}
                    aria-label={`View details for ${order.orderNumber}`}
                  >
                    <Eye className="h-3.5 w-3.5 text-slate-600" />
                  </Button>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={7} className="p-8">
                <EmptyState
                  title="No matching orders"
                  description="No operational orders match your search criteria or active status filter."
                  actionLabel="Reset Search & Filters"
                  onAction={onReset}
                />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
