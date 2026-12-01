"use client";

import React from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DealershipOptionDTO } from "@/features/orders/api/orders-api";
import { PreOrderQueryInput } from "@/types/pre-orders/schemas";

interface PreOrderFiltersBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  status: PreOrderQueryInput["status"];
  onStatusChange: (val: PreOrderQueryInput["status"]) => void;
  dealershipId: string;
  onDealershipChange: (val: string) => void;
  dealerships: DealershipOptionDTO[];
  fromDate: string;
  onFromDateChange: (val: string) => void;
  toDate: string;
  onToDateChange: (val: string) => void;
}

export function PreOrderFiltersBar({
  search,
  onSearchChange,
  status,
  onStatusChange,
  dealershipId,
  onDealershipChange,
  dealerships,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
}: PreOrderFiltersBarProps) {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search pre-order # or dealership..."
            className="pl-9 pr-8 h-10"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => onStatusChange(e.target.value as PreOrderQueryInput["status"])}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PARTIALLY_AVAILABLE">Partially Available</option>
          <option value="READY_FOR_FULFILLMENT">Ready for Fulfillment</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="REJECTED">Rejected</option>
        </select>

        <select
          aria-label="Filter by dealership"
          value={dealershipId}
          onChange={(e) => onDealershipChange(e.target.value)}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All Dealerships</option>
          {dealerships.map((d) => (
            <option key={d.dealershipId} value={d.dealershipId}>
              {d.name} ({d.code})
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            className="h-10 text-xs"
          />
          <Input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            className="h-10 text-xs"
          />
        </div>
      </div>
    </div>
  );
}
