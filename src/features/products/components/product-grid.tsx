"use client";

import React from "react";
import { Package, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { CatalogProductDTO, CatalogPaginationDTO } from "@/types/catalog/product";
import { ProductCard } from "./product-card";

interface ProductGridProps {
  products: CatalogProductDTO[];
  pagination?: CatalogPaginationDTO;
  isLoading: boolean;
  onPageChange: (newPage: number) => void;
  onSelectProduct: (product: CatalogProductDTO) => void;
  onResetFilters: () => void;
}

export function ProductGrid({
  products,
  pagination,
  isLoading,
  onPageChange,
  onSelectProduct,
  onResetFilters,
}: ProductGridProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-border/60 bg-card p-4 space-y-3"
          >
            <div className="flex justify-between">
              <Skeleton className="h-5 w-20 rounded" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-5 w-4/5 rounded" />
            <Skeleton className="h-4 w-full rounded" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-12 rounded" />
            </div>
            <div className="pt-3 border-t border-border/40 flex justify-between items-center">
              <Skeleton className="h-6 w-24 rounded" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <EmptyState
        icon={<Package className="h-6 w-6" />}
        title="No Products Found"
        description="No products match the selected filters or search query. Try clearing filters or syncing from ERP."
        actionLabel="Reset Filters"
        onAction={onResetFilters}
      />
    );
  }

  const currentPage = pagination?.page || 1;
  const totalPages = pagination?.totalPages || 1;
  const total = pagination?.total || products.length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onSelect={onSelectProduct}
          />
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-border/60 text-xs text-muted-foreground">
          <div>
            Showing <span className="font-medium text-foreground">{products.length}</span> of{" "}
            <span className="font-medium text-foreground">{total}</span> products (Page{" "}
            <span className="font-medium text-foreground">{currentPage}</span> of{" "}
            <span className="font-medium text-foreground">{totalPages}</span>)
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => onPageChange(currentPage - 1)}
              className="gap-1 h-8 px-2.5"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => onPageChange(currentPage + 1)}
              className="gap-1 h-8 px-2.5"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
