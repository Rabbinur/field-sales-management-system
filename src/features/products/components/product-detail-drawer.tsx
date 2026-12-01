"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Layers,
  Server,
  Boxes,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { CatalogProductDTO } from "@/types/catalog/product";
import { useGetProductByIdQuery } from "@/features/products/api/products-api";

interface ProductDetailDrawerProps {
  product: CatalogProductDTO | null;
  onClose: () => void;
}

export function ProductDetailDrawer({
  product,
  onClose,
}: ProductDetailDrawerProps) {
  const { data, isLoading } = useGetProductByIdQuery(
    { id: product?.id || "", checkStock: true },
    { skip: !product }
  );

  const displayProduct = data?.data || product;

  if (!product) return null;

  const formattedPrice = displayProduct
    ? new Intl.NumberFormat("en-BD", {
        style: "currency",
        currency: displayProduct.currency || "BDT",
        minimumFractionDigits: 2,
      }).format(displayProduct.basePrice)
    : "";

  return (
    <Dialog open={Boolean(product)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="border-b border-border/50 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground">
              {displayProduct?.sku}
            </span>
            <Badge
              variant="outline"
              className={
                displayProduct?.isActive
                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-xs"
                  : "bg-muted text-muted-foreground text-xs"
              }
            >
              {displayProduct?.isActive ? "Active in Catalog" : "Inactive"}
            </Badge>
            {displayProduct?.isMock && (
              <Badge
                variant="outline"
                className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-xs"
              >
                MOCK ERP
              </Badge>
            )}
          </div>
          <DialogTitle className="text-xl font-bold text-foreground">
            {displayProduct?.name}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {displayProduct?.description || "No description provided by authoritative ERP master."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-3">
          {/* Attributes Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-muted/40 border border-border/50 text-xs">
            <div>
              <span className="text-muted-foreground block text-[11px] font-medium">Category</span>
              <span className="font-semibold text-foreground flex items-center gap-1 mt-0.5">
                <Layers className="h-3.5 w-3.5 text-primary" />
                {displayProduct?.category}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px] font-medium">Sales Unit</span>
              <span className="font-semibold text-foreground uppercase mt-0.5 block">
                {displayProduct?.unit}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px] font-medium">Master Base Price</span>
              <span className="font-bold text-foreground text-sm mt-0.5 block">
                {formattedPrice}
              </span>
            </div>
          </div>

          {/* Real-time Inventory Status */}
          <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Boxes className="h-4 w-4 text-primary" />
                <h4 className="text-sm font-semibold text-foreground">Real-Time ERP Inventory</h4>
              </div>
              <span className="text-[11px] text-muted-foreground">Live Query</span>
            </div>

            {isLoading ? (
              <div className="space-y-2 py-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : displayProduct?.stock ? (
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="p-3 rounded-lg bg-muted/30 border border-border/40">
                  <span className="text-[11px] text-muted-foreground block">Available Stock</span>
                  <span className="text-lg font-bold text-foreground">
                    {displayProduct.stock.available}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-muted/30 border border-border/40">
                  <span className="text-[11px] text-muted-foreground block">Reserved</span>
                  <span className="text-lg font-bold text-foreground">
                    {displayProduct.stock.reserved}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-muted/30 border border-border/40">
                  <span className="text-[11px] text-muted-foreground block">Fulfillment</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    {displayProduct.stock.inStock ? (
                      <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> In Stock
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-destructive flex items-center gap-1">
                        <XCircle className="h-3.5 w-3.5" /> Out of Stock
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-2">
                Live stock inquiry returned no warehouse records for this SKU.
              </p>
            )}
          </div>

          {/* ERP Integration Metadata */}
          <div className="rounded-xl border border-border/60 bg-card p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-1.5 text-foreground font-semibold mb-2">
              <Server className="h-3.5 w-3.5 text-primary" />
              Authority & Integration Metadata
            </div>

            <div className="flex justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">ERP External ID</span>
              <span className="font-mono font-medium text-foreground">
                {displayProduct?.erpProductId}
              </span>
            </div>

            <div className="flex justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Source Provider</span>
              <span className="font-medium text-foreground">
                {displayProduct?.sourceProvider} Provider
              </span>
            </div>

            <div className="flex justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Last Synced to FSMS</span>
              <span className="text-foreground">
                {displayProduct?.lastSyncedAt
                  ? new Date(displayProduct.lastSyncedAt).toLocaleString()
                  : "N/A"}
              </span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-muted-foreground">FSMS Document ID</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {displayProduct?.id}
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border/50">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
