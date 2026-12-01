"use client";

import React, { useState } from "react";
import { Search, Plus, Check, Package, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetProductsQuery } from "@/features/products/api/products-api";
import { CatalogProductDTO } from "@/types/catalog/product";
import { CartItem } from "@/features/orders/store/cart-slice";

interface OrderCatalogPickerProps {
  cartItems: CartItem[];
  onAddProduct: (product: CatalogProductDTO, qty: number) => void;
}

export function OrderCatalogPicker({ cartItems, onAddProduct }: OrderCatalogPickerProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [page, setPage] = useState(1);

  const { data, isLoading, isFetching } = useGetProductsQuery({
    page,
    limit: 12,
    search: search.trim() || undefined,
    category: category !== "ALL" ? category : undefined,
    status: "ACTIVE",
  });

  const products = data?.data || [];
  const categories = data?.categories || [];
  const pagination = data?.pagination;

  const getCartQuantity = (sku: string) =>
    cartItems.find((i) => i.sku === sku)?.quantity || 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search catalog by product name or SKU..."
            className="pl-9 pr-8 h-11"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {categories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setCategory("ALL");
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-full border whitespace-nowrap shrink-0 ${
                category === "ALL"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => {
                  setCategory(cat.name);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-full border whitespace-nowrap shrink-0 ${
                  category === cat.name
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                {cat.name} ({cat.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading || isFetching ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          <Package className="h-8 w-8 mx-auto mb-2 opacity-50" />
          No active products match your search.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {products.map((product) => {
              const inCartQty = getCartQuantity(product.sku);
              return (
                <div
                  key={product.id}
                  data-testid={`catalog-item-${product.sku}`}
                  className="rounded-xl border border-border/70 bg-card p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {product.sku}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {product.category}
                      </Badge>
                    </div>
                    <h3 className="font-semibold text-sm text-foreground line-clamp-2">
                      {product.name}
                    </h3>
                    <div className="text-xs text-muted-foreground mt-1">
                      Unit: <span className="uppercase font-medium">{product.unit}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">ERP Base Price</span>
                      <span className="text-sm font-bold text-foreground">
                        {product.currency} {product.basePrice.toLocaleString()}
                      </span>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant={inCartQty > 0 ? "secondary" : "default"}
                      onClick={() => onAddProduct(product, 1)}
                      className="h-10 px-3.5 gap-1.5 shrink-0"
                    >
                      {inCartQty > 0 ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-600" />
                          In Cart ({inCartQty})
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4" />
                          Add
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage(pagination.page - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage(pagination.page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
