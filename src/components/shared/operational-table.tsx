"use client";

import * as React from "react";
import { Order } from "@/types";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { OperationalTableToolbar } from "./operational-table-toolbar";
import {
  OperationalTableDesktop,
  SortField,
  SortOrder,
} from "./operational-table-desktop";
import { OperationalTableMobile } from "./operational-table-mobile";

interface OperationalTableProps {
  orders: Order[];
  onSelectOrder: (order: Order) => void;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  pageSize?: number;
}

export function OperationalTable({
  orders,
  onSelectOrder,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  pageSize = 5,
}: OperationalTableProps) {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [sortField, setSortField] = React.useState<SortField>("createdAt");
  const [sortOrder, setSortOrder] = React.useState<SortOrder>("desc");
  const [currentPage, setCurrentPage] = React.useState(1);

  const handleReset = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setSortField("createdAt");
    setSortOrder("desc");
    setCurrentPage(1);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
    setCurrentPage(1);
  };

  const filteredOrders = React.useMemo(() => {
    return orders.filter((order) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        order.orderNumber.toLowerCase().includes(term) ||
        order.retailerName.toLowerCase().includes(term) ||
        order.srName.toLowerCase().includes(term) ||
        order.dealershipName.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "all" ? true : order.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, searchTerm, statusFilter]);

  const sortedOrders = React.useMemo(() => {
    return [...filteredOrders].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case "orderNumber":
          comparison = a.orderNumber.localeCompare(b.orderNumber);
          break;
        case "retailerName":
          comparison = a.retailerName.localeCompare(b.retailerName);
          break;
        case "total":
          comparison = a.total - b.total;
          break;
        case "createdAt":
          comparison =
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });
  }, [filteredOrders, sortField, sortOrder]);

  const totalItems = sortedOrders.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedOrders = React.useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return sortedOrders.slice(startIndex, startIndex + pageSize);
  }, [sortedOrders, safeCurrentPage, pageSize]);

  const startIndexDisplay = totalItems === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endIndexDisplay = Math.min(safeCurrentPage * pageSize, totalItems);
  const isFiltered =
    searchTerm !== "" ||
    statusFilter !== "all" ||
    sortField !== "createdAt" ||
    sortOrder !== "desc";

  return (
    <div className="rounded-xl border border-border bg-white shadow-xs overflow-hidden">
      <OperationalTableToolbar
        searchTerm={searchTerm}
        onSearchChange={(val) => {
          setSearchTerm(val);
          setCurrentPage(1);
        }}
        statusFilter={statusFilter}
        onStatusFilterChange={(val) => {
          setStatusFilter(val);
          setCurrentPage(1);
        }}
        isFiltered={isFiltered}
        onReset={handleReset}
        disabled={isLoading || isError}
      />

      {isError ? (
        <div className="p-8">
          <ErrorState
            title="Unable to load orders"
            message={errorMessage || "An operational error occurred while reading the order records."}
            onRetry={onRetry}
          />
        </div>
      ) : isLoading ? (
        <div className="p-4 space-y-3">
          {Array.from({ length: pageSize }).map((_, idx) => (
            <Skeleton key={idx} className="h-10 w-full rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : (
        <>
          <OperationalTableDesktop
            orders={paginatedOrders}
            onSelectOrder={onSelectOrder}
            sortField={sortField}
            sortOrder={sortOrder}
            onSort={handleSort}
            onReset={handleReset}
          />

          <OperationalTableMobile
            orders={paginatedOrders}
            onSelectOrder={onSelectOrder}
            onReset={handleReset}
          />

          {totalItems > 0 && (
            <div className="px-4 py-3 border-t border-border bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
              <div>
                Showing <strong className="text-slate-800">{startIndexDisplay}</strong> to{" "}
                <strong className="text-slate-800">{endIndexDisplay}</strong> of{" "}
                <strong className="text-slate-800">{totalItems}</strong> records
              </div>

              {totalPages > 1 && (
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={safeCurrentPage === 1}
                        className={safeCurrentPage === 1 ? "pointer-events-none opacity-40" : "cursor-pointer"}
                      />
                    </PaginationItem>

                    {Array.from({ length: totalPages }).map((_, i) => {
                      const pageNum = i + 1;
                      return (
                        <PaginationItem key={pageNum}>
                          <PaginationLink
                            isActive={pageNum === safeCurrentPage}
                            onClick={() => setCurrentPage(pageNum)}
                            className="cursor-pointer"
                          >
                            {pageNum}
                          </PaginationLink>
                        </PaginationItem>
                      );
                    })}

                    <PaginationItem>
                      <PaginationNext
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={safeCurrentPage === totalPages}
                        className={safeCurrentPage === totalPages ? "pointer-events-none opacity-40" : "cursor-pointer"}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
