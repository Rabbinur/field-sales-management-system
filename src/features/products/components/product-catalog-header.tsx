"use client";

import React from "react";
import { Package, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CatalogSyncStatusDTO } from "@/types/catalog/product";

interface ProductCatalogHeaderProps {
  syncStatus?: CatalogSyncStatusDTO;
  isSyncing: boolean;
  onSync: () => void;
}

export function ProductCatalogHeader({
  syncStatus,
  isSyncing,
  onSync,
}: ProductCatalogHeaderProps) {
  const isMock = syncStatus?.isMock ?? true;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/60">
      <div>
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Product Catalog
              </h1>
              {isMock && (
                <Badge
                  variant="outline"
                  className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-xs font-semibold gap-1"
                >
                  <Sparkles className="h-3 w-3" />
                  MOCK ERP ACTIVE
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              Authoritative ERP master catalog cache and real-time inventory levels
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          onClick={onSync}
          disabled={isSyncing}
          variant="outline"
          className="gap-2 shrink-0 border-primary/20 hover:border-primary/40 text-primary hover:text-primary transition-colors"
        >
          <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
          {isSyncing ? "Syncing ERP..." : "Sync from ERP"}
        </Button>
      </div>
    </div>
  );
}
