"use client";

import React from "react";
import { Layers, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CatalogProductDTO } from "@/types/catalog/product";

interface ProductCardProps {
  product: CatalogProductDTO;
  onSelect: (product: CatalogProductDTO) => void;
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const formattedPrice = new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: product.currency || "BDT",
    minimumFractionDigits: 2,
  }).format(product.basePrice);

  return (
    <div
      onClick={() => onSelect(product)}
      className="group relative rounded-xl border border-border/70 bg-card hover:bg-card/90 hover:border-primary/40 hover:shadow-md transition-all p-4 flex flex-col justify-between cursor-pointer"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
            {product.sku}
          </span>
          <div className="flex items-center gap-1.5">
            {product.isActive ? (
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px] px-1.5 py-0">
                Active
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-muted text-muted-foreground text-[10px] px-1.5 py-0">
                Inactive
              </Badge>
            )}
          </div>
        </div>

        <h3 className="font-semibold text-foreground text-sm leading-snug group-hover:text-primary transition-colors line-clamp-2">
          {product.name}
        </h3>

        {product.description && (
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
            {product.description}
          </p>
        )}

        <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/5 text-primary text-[11px] font-medium border border-primary/10">
            <Layers className="h-3 w-3" />
            {product.category}
          </span>
          <span className="text-muted-foreground/60">•</span>
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {product.unit}
          </span>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between gap-2">
        <div>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground block font-medium">
            Base Price
          </span>
          <span className="text-base font-bold text-foreground tracking-tight">
            {formattedPrice}
          </span>
        </div>

        <button
          type="button"
          className="h-8 w-8 rounded-lg bg-muted/60 group-hover:bg-primary group-hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-all shrink-0"
          aria-label="View product details"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
