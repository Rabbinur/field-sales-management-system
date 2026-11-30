"use client";

import * as React from "react";
import { Search, SlidersHorizontal, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface OperationalTableToolbarProps {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  statusFilter: string;
  onStatusFilterChange: (val: string) => void;
  isFiltered: boolean;
  onReset: () => void;
  disabled?: boolean;
}

export function OperationalTableToolbar({
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  isFiltered,
  onReset,
  disabled = false,
}: OperationalTableToolbarProps) {
  return (
    <div className="p-4 border-b border-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50/50">
      <div className="relative flex-1 max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by order #, retailer, SR, dealer..."
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-9 h-9 text-xs"
          disabled={disabled}
        />
      </div>

      <div className="flex items-center gap-2">
        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          disabled={disabled}
          className="h-9 rounded-lg border border-border bg-white px-3 py-1 text-xs text-slate-700 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <option value="all">All Operational Statuses</option>
          <option value="new">Draft / New</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="assigned">Assigned to SR</option>
          <option value="in_transit">En Route</option>
          <option value="delivered">Delivered</option>
          <option value="offline_queued">Offline Queued</option>
        </select>

        {isFiltered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="h-9 text-xs text-muted-foreground hover:text-slate-900"
            title="Reset all filters and sorting"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" />
            Reset
          </Button>
        )}

        <Button variant="outline" size="sm" className="h-9 gap-1 text-xs">
          <SlidersHorizontal className="h-3.5 w-3.5 mr-1" />
          Filters
        </Button>
      </div>
    </div>
  );
}
