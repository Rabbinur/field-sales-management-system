"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, Clock, Layers, Package, Server } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CatalogSyncStatusDTO } from "@/types/catalog/product";

interface CatalogSyncBannerProps {
  syncStatus?: CatalogSyncStatusDTO;
}

export function CatalogSyncBanner({ syncStatus }: CatalogSyncBannerProps) {
  if (!syncStatus) return null;

  const isFailed = syncStatus.status === "FAILED";
  const isPartial = syncStatus.status === "PARTIAL";
  const isInProgress = syncStatus.status === "IN_PROGRESS";

  const formattedTime = syncStatus.lastSyncAt
    ? new Date(syncStatus.lastSyncAt).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Never";

  return (
    <div className="space-y-3">
      {(isFailed || isPartial) && syncStatus.lastError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 flex items-start gap-3 text-destructive">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="text-sm">
            <span className="font-semibold">Catalog Sync Alert: </span>
            {syncStatus.lastError}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-border/60 bg-card/60 backdrop-blur-sm p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Server className="h-3.5 w-3.5 text-primary" />
            <span className="font-medium">Authority:</span>
            <span className="text-foreground font-semibold">
              {syncStatus.providerType} ERP
            </span>
          </div>

          <div className="h-3.5 w-px bg-border/60 hidden sm:block" />

          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Last Synced:</span>
            <span className="text-foreground font-medium">{formattedTime}</span>
          </div>

          <div className="h-3.5 w-px bg-border/60 hidden sm:block" />

          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Package className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Products:</span>
            <span className="text-foreground font-semibold">
              {syncStatus.totalProductsInCatalog}
            </span>
          </div>

          <div className="h-3.5 w-px bg-border/60 hidden sm:block" />

          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Layers className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Categories:</span>
            <span className="text-foreground font-semibold">
              {syncStatus.totalCategoriesCount}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isInProgress ? (
            <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/20 animate-pulse">
              Syncing...
            </Badge>
          ) : isFailed ? (
            <Badge variant="destructive">Sync Failed</Badge>
          ) : isPartial ? (
            <Badge variant="outline" className="bg-amber-500/10 text-amber-500 border-amber-500/20">
              Partial Sync
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Synced & Verified
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
